import { validWarranty } from '../documentCabinet';
import { announceChange } from './changes';
import { readVault, writeVault } from './vault';
import { newBookmarks, parseBookmarks, type Bookmark } from '../bookmarks';
import { isVaultBackup } from '../vault';
import {
  SHOPPING_LIST_KEY,
  draftPrefix as EDITOR_DRAFT_PREFIX,
  draftAttachments,
  extractFiles,
  mergePreferences,
  packVault,
  parsePersonal,
  readPreferences,
  verifyVault,
  writePreferences,
  type EditorData,
  type Draft,
} from './personalBackup';
export { SHOPPING_LIST_KEY } from './personalBackup';
import { backupBlob, decodeFiles, encodeFile, type Progress, type SourceFile } from './backupFiles';
import { summarizeUsage } from './usage';
import {
  groups,
  planImport,
  type ImportOptions,
  type BackupFile,
  type LifeManualBackup,
} from './backupPlan';
import { attachmentIds, allAttachments, noteAttachments } from '../attachments';
import { checkCurrent, EditConflict, signature } from './revisions';
import { validTimestamp, daysFromDate } from '../dueDates';
import { isTrashExpired } from '../dataSafety';
import type {
  AppData,
  AddMode,
  Attachment,
  DocumentItem,
  NoteEntry,
  PendingAttachment,
  Recipe,
  TaskItem,
  TrashEntry,
} from '../types';

const DATABASE_NAME = 'life-manual';
const DATABASE_VERSION = 6;
const SEED_REMOVAL_VERSION = 6;
const RECORDS_STORE = 'records';
const ATTACHMENTS_STORE = 'attachments';
const RECIPES_STORE = 'recipes';
const DOCUMENTS_STORE = 'documents';
const TASKS_STORE = 'tasks';
const NOTES_STORE = 'notes';
const SETTINGS_STORE = 'settings';
const BOOKMARKS_KEY = 'bookmarks-v1';
const CURRENT_BACKUP_VERSION = 5;
const IMPORT_EPOCH = 'import-epoch';
const DRAFT_EPOCH = 'draft-epoch';
const DEPRECATED_SEED_IDS = {
  recipes: ['egg-tomato', 'pepper-egg', 'potato-chicken'],
  documents: ['socket', 'invoice'],
  tasks: ['task-backup', 'task-shopping'],
} as const;

function recordStore(item: Recipe | DocumentItem): string {
  return 'ingredients' in item ? RECIPES_STORE : DOCUMENTS_STORE;
}

function trashStore(kind: TrashEntry['kind']): string {
  switch (kind) {
    case 'recipe':
      return RECIPES_STORE;
    case 'document':
      return DOCUMENTS_STORE;
    case 'task':
      return TASKS_STORE;
    case 'note':
      return NOTES_STORE;
  }
}

interface LegacyRecord {
  id: string;
  kind: '菜品' | '维修' | '文件' | '图片' | '通用';
  title: string;
  detail: string;
  date: string;
  createdAt: number;
  ingredients?: string[];
  attachmentName?: string;
  hasFile?: boolean;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = (event) => {
      const database = request.result;
      const oldVersion = (event as IDBVersionChangeEvent).oldVersion;
      if (!database.objectStoreNames.contains(RECORDS_STORE)) {
        database.createObjectStore(RECORDS_STORE, { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains(ATTACHMENTS_STORE)) {
        database.createObjectStore(ATTACHMENTS_STORE);
      }
      if (!database.objectStoreNames.contains(RECIPES_STORE))
        database.createObjectStore(RECIPES_STORE, { keyPath: 'id' });
      if (!database.objectStoreNames.contains(DOCUMENTS_STORE))
        database.createObjectStore(DOCUMENTS_STORE, { keyPath: 'id' });
      if (!database.objectStoreNames.contains(TASKS_STORE))
        database.createObjectStore(TASKS_STORE, { keyPath: 'id' });
      if (!database.objectStoreNames.contains(NOTES_STORE))
        database.createObjectStore(NOTES_STORE, { keyPath: 'id' });
      if (!database.objectStoreNames.contains(SETTINGS_STORE))
        database.createObjectStore(SETTINGS_STORE);
      if (oldVersion > 0 && oldVersion < SEED_REMOVAL_VERSION) {
        const transaction = request.transaction!;
        DEPRECATED_SEED_IDS.recipes.forEach((id) =>
          transaction.objectStore(RECIPES_STORE).delete(id),
        );
        DEPRECATED_SEED_IDS.documents.forEach((id) =>
          transaction.objectStore(DOCUMENTS_STORE).delete(id),
        );
        DEPRECATED_SEED_IDS.tasks.forEach((id) => transaction.objectStore(TASKS_STORE).delete(id));
      }
      if (oldVersion > 0) request.transaction?.objectStore(SETTINGS_STORE).put(true, 'initialized');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function complete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error('保存已中止'));
  });
}

// Serialize draft reads, writes and removal so a late autosave cannot revive a saved draft.
let draftQueue: Promise<unknown> = Promise.resolve();
function queueDraft<T>(operation: () => Promise<T>): Promise<T> {
  const result = draftQueue.catch(() => undefined).then(operation);
  draftQueue = result;
  return result;
}

export type DraftGuard = {
  token?: string;
  epoch?: string;
  owner?: { store: 'recipes' | 'notes' | 'documents'; id: string; logId?: string };
};
export function draftIsCurrent(
  guard: DraftGuard,
  current: { token?: string } | undefined,
  epoch: string | undefined,
) {
  return guard.epoch === epoch && current?.token === guard.token;
}
export function loadEditorDraft<T>(key: string, guard: DraftGuard): Promise<T | undefined> {
  return queueDraft(async () => {
    const database = await openDatabase();
    try {
      const store = database.transaction(SETTINGS_STORE).objectStore(SETTINGS_STORE);
      const [value, epoch] = await Promise.all([
        requestResult<T | undefined>(store.get(EDITOR_DRAFT_PREFIX + key)),
        requestResult<string | undefined>(store.get(DRAFT_EPOCH)),
      ]);
      guard.epoch = epoch;
      guard.token = (value as { token?: string } | undefined)?.token;
      return value;
    } finally {
      database.close();
    }
  });
}

export function saveEditorDraft<T>(key: string, value: T, guard: DraftGuard): Promise<void> {
  return queueDraft(async () => {
    const database = await openDatabase();
    try {
      const owner = guard.owner;
      const transaction = database.transaction(
        owner ? [SETTINGS_STORE, owner.store] : [SETTINGS_STORE],
        'readwrite',
      );
      const store = transaction.objectStore(SETTINGS_STORE);
      const [current, epoch] = await Promise.all([
        requestResult(store.get(EDITOR_DRAFT_PREFIX + key)),
        requestResult(store.get(DRAFT_EPOCH)),
      ]);
      if (owner && value !== undefined) {
        const record = await requestResult<Recipe | DocumentItem | NoteEntry | undefined>(
          transaction.objectStore(owner.store).get(owner.id),
        );
        if (
          !record ||
          (owner.logId &&
            (!('ingredients' in record) ||
              !record.cookingRecords?.some((r) => r.id === owner.logId)))
        )
          throw new EditConflict();
      }
      if (!draftIsCurrent(guard, current, epoch)) {
        // A competing editor owns the stored draft. Only discard our local copy.
        if (value === undefined) return;
        throw new EditConflict('其他窗口已保存这份草稿');
      }
      if (value === undefined) store.delete(EDITOR_DRAFT_PREFIX + key);
      else store.put(value, EDITOR_DRAFT_PREFIX + key);
      await complete(transaction);
      if (key === SHOPPING_LIST_KEY) announceChange('shopping');
      guard.token = (value as { token?: string } | undefined)?.token;
    } finally {
      database.close();
    }
  });
}

function editorRange() {
  return IDBKeyRange.bound(EDITOR_DRAFT_PREFIX, EDITOR_DRAFT_PREFIX + '\uffff');
}

function toRecipe(record: LegacyRecord): Recipe {
  return {
    id: record.id,
    title: record.title.replace(/ ·.*/, ''),
    notes: record.detail,
    ingredients: record.ingredients || [],
    category: '家常菜',
    date: record.date,
    createdAt: record.createdAt,
    attachmentName: record.attachmentName,
    hasFile: record.hasFile,
  };
}

function toDocument(record: LegacyRecord): DocumentItem {
  const category =
    record.kind === '维修' ? '家庭与房屋' : record.kind === '文件' ? '发票与保修' : '其他';
  return {
    id: record.id,
    title: record.title,
    description: record.detail,
    category,
    important: record.kind === '文件',
    date: record.date,
    createdAt: record.createdAt,
    attachmentName: record.attachmentName,
    hasFile: record.hasFile,
    isImage: record.kind === '图片',
  };
}

export async function loadAppData(): Promise<
  AppData & { trashItems: TrashEntry[]; epoch: string | null; bookmarks: Bookmark[] }
> {
  const database = await openDatabase();
  const snapshot = database.transaction([...groups, SETTINGS_STORE]);
  let [recipes, documents, tasks, notes, initialized, epoch, bookmarks] = await Promise.all([
    requestResult(snapshot.objectStore(RECIPES_STORE).getAll()) as Promise<Recipe[]>,
    requestResult(snapshot.objectStore(DOCUMENTS_STORE).getAll()) as Promise<DocumentItem[]>,
    requestResult(snapshot.objectStore(TASKS_STORE).getAll()) as Promise<TaskItem[]>,
    requestResult(snapshot.objectStore(NOTES_STORE).getAll()) as Promise<NoteEntry[]>,
    requestResult(snapshot.objectStore(SETTINGS_STORE).get('initialized')) as Promise<
      boolean | undefined
    >,
    requestResult<string | undefined>(snapshot.objectStore(SETTINGS_STORE).get(DRAFT_EPOCH)),
    requestResult<Bookmark[] | undefined>(snapshot.objectStore(SETTINGS_STORE).get(BOOKMARKS_KEY)),
  ]);
  if (!initialized && !recipes.length && !documents.length) {
    const legacy = (await requestResult(
      database.transaction(RECORDS_STORE).objectStore(RECORDS_STORE).getAll(),
    )) as LegacyRecord[];
    recipes = legacy.length ? legacy.filter((item) => item.kind === '菜品').map(toRecipe) : [];
    documents = legacy.length ? legacy.filter((item) => item.kind !== '菜品').map(toDocument) : [];
    const transaction = database.transaction([RECIPES_STORE, DOCUMENTS_STORE], 'readwrite');
    recipes.forEach((item) => transaction.objectStore(RECIPES_STORE).put(item));
    documents.forEach((item) => transaction.objectStore(DOCUMENTS_STORE).put(item));
    await complete(transaction);
  }
  if (!initialized) {
    const transaction = database.transaction(SETTINGS_STORE, 'readwrite');
    transaction.objectStore(SETTINGS_STORE).put(true, 'initialized');
    await complete(transaction);
  }
  const trash = collectTrash({ recipes, documents, tasks, notes });
  const now = Date.now();
  const expired = trash.filter((entry) => isTrashExpired(entry.item.deletedAt, now));
  if (expired.length) {
    await permanentlyDeleteEntries(database, expired);
    database.close();
    return loadAppData();
  }
  database.close();
  const newest = <T extends { createdAt: number }>(items: T[]) =>
    items.sort((a, b) => b.createdAt - a.createdAt);
  return {
    epoch: epoch ?? null,
    bookmarks: bookmarks ?? [],
    trashItems: trash,
    recipes: newest(recipes.filter((item) => item.deletedAt === undefined)),
    documents: newest(documents.filter((item) => item.deletedAt === undefined)),
    tasks: newest(tasks.filter((item) => item.deletedAt === undefined)),
    notes: newest(notes.filter((item) => item.deletedAt === undefined)),
  };
}

// Keep unrelated edits from another tab and reject stale edits to the same link.
export async function writeBookmark(
  previous: Bookmark | undefined,
  next: Bookmark | undefined,
  epoch: string | null,
) {
  const database = await openDatabase();
  const tx = database.transaction(SETTINGS_STORE, 'readwrite');
  database.close();
  const settings = tx.objectStore(SETTINGS_STORE);
  const [stored] = await Promise.all([
    requestResult<Bookmark[] | undefined>(settings.get(BOOKMARKS_KEY)),
    checkEpoch(tx, epoch),
  ]);
  const items = stored ?? [];
  const id = previous?.id ?? next?.id;
  checkCurrent(
    items.find((item) => item.id === id),
    previous,
  );
  const others = items.filter((item) => item.id !== id);
  if (next) {
    const [entry] = parseBookmarks([next]);
    if (others.some((item) => item.url === entry.url))
      throw new Error('这个网址已收藏，请直接编辑已有收藏。');
    others.unshift(entry);
  }
  settings.put(others, BOOKMARKS_KEY);
  await complete(tx);
  announceChange('records');
}

function checkFiles(ids: string[], previous: string[], files: PendingAttachment[]) {
  const available = new Set([...previous, ...files.map((file) => file.id)]);
  if (ids.some((id) => !available.has(id)))
    throw new EditConflict('草稿中有已被移除的附件，请移除失效的附件或重新添加后再保存。');
}

// This check shares the write transaction so a clear/replace cannot race a stale submit.
async function checkEpoch(tx: IDBTransaction, epoch: string | null) {
  const current = await requestResult(tx.objectStore(SETTINGS_STORE).get(DRAFT_EPOCH));
  if ((current ?? null) !== epoch)
    throw new EditConflict('数据已清空或覆盖。请复制需要保留的内容，关闭后重新打开。');
}

async function putItem(
  store: string,
  item: Recipe | DocumentItem | TaskItem | NoteEntry,
  files: PendingAttachment[] = [],
  removedIds: string[] = [],
  expected?: Recipe | DocumentItem | TaskItem | NoteEntry,
  epoch?: string | null,
): Promise<void> {
  const database = await openDatabase();
  const stores = removedIds.length
    ? backupStores
    : files.length
      ? [store, ATTACHMENTS_STORE]
      : [store];
  const transaction = database.transaction(
    epoch === undefined ? stores : [...new Set([...stores, SETTINGS_STORE])],
    'readwrite',
  );
  database.close();
  if (epoch !== undefined) await checkEpoch(transaction, epoch);
  const target = transaction.objectStore(store);
  const current = await requestResult(target.get(item.id));
  checkCurrent(current, expected);
  if ('content' in item || 'description' in item) {
    const ids = 'content' in item ? noteAttachments(item).map((f) => f.id) : attachmentIds(item);
    const previous =
      expected && 'content' in expected
        ? noteAttachments(expected).map((f) => f.id)
        : expected && 'description' in expected
          ? attachmentIds(expected)
          : [];
    checkFiles(ids, previous, files);
  }
  target.put(item);
  files.forEach(({ id, file }) => transaction.objectStore(ATTACHMENTS_STORE).put(file, id));
  if (removedIds.length) await removeUnreferenced(transaction, removedIds);
  await complete(transaction);
  announceChange('records');
}

export const insertRecipe = (item: Recipe, files?: PendingAttachment[], epoch?: string | null) =>
  putItem(RECIPES_STORE, item, files, [], undefined, epoch);
export const insertDocument = (
  item: DocumentItem,
  files?: PendingAttachment[],
  epoch?: string | null,
) => putItem(DOCUMENTS_STORE, item, files, [], undefined, epoch);
// Read and modify in the same transaction so an undo never restores an outdated recipe.
export async function modifyRecipe(
  id: string,
  change: (current: Recipe) => Recipe,
  files: PendingAttachment[] = [],
  epoch?: string | null,
): Promise<Recipe> {
  const db = await openDatabase();
  const tx = db.transaction(backupStores, 'readwrite');
  const store = tx.objectStore(RECIPES_STORE);
  db.close();
  if (epoch !== undefined) await checkEpoch(tx, epoch);
  const current = await requestResult<Recipe | undefined>(store.get(id));
  if (!current || current.deletedAt !== undefined) throw new EditConflict();
  const updated = change(current);
  if (updated === current) return current;
  const blobs = tx.objectStore(ATTACHMENTS_STORE);
  checkFiles(attachmentIds(updated), attachmentIds(current), files);
  const kept = new Set(attachmentIds(updated));
  const removed = attachmentIds(current).filter((id) => !kept.has(id));
  const remainingLogs = new Set(updated.cookingRecords?.map((log) => log.id));
  for (const log of current.cookingRecords ?? [])
    if (!remainingLogs.has(log.id))
      tx.objectStore(SETTINGS_STORE).delete(EDITOR_DRAFT_PREFIX + 'cooking:' + id + ':' + log.id);
  for (const file of files) if (kept.has(file.id)) blobs.put(file.file, file.id);
  store.put(updated);
  if (removed.length) await removeUnreferenced(tx, removed);
  await complete(tx);
  announceChange('records');
  return updated;
}

export async function updateRecord(
  item: Recipe | DocumentItem,
  previous: Recipe | DocumentItem,
  files: PendingAttachment[],
  epoch?: string | null,
): Promise<void> {
  const retained = new Set(attachmentIds(item));
  const removed = attachmentIds(previous).filter((id) => !retained.has(id));
  await putItem(recordStore(item), item, files, removed, previous, epoch);
}

export function saveNoteFiles(
  item: NoteEntry,
  files: PendingAttachment[],
  previous?: NoteEntry,
  epoch?: string | null,
) {
  const kept = new Set(noteAttachments(item).map((file) => file.id));
  const removed = previous
    ? noteAttachments(previous)
        .map((file) => file.id)
        .filter((id) => !kept.has(id))
    : [];
  return putItem(NOTES_STORE, item, files, removed, previous, epoch);
}
export async function bulkUpdateItems(
  mode: AddMode,
  items: Array<Recipe | DocumentItem>,
  originals: Array<Recipe | DocumentItem>,
): Promise<void> {
  if (!items.length) return;
  const storeName = mode === 'recipes' ? RECIPES_STORE : DOCUMENTS_STORE;
  const database = await openDatabase();
  const transaction = database.transaction(storeName, 'readwrite');
  const store = transaction.objectStore(storeName);
  database.close();
  const current = await Promise.all(items.map((item) => requestResult(store.get(item.id))));
  current.forEach((value, i) => checkCurrent(value, originals[i]));
  items.forEach((item) => store.put(item));
  await complete(transaction);
  announceChange('records');
}

export async function moveToTrash(item: Recipe | DocumentItem | NoteEntry): Promise<TrashEntry> {
  const kind = 'content' in item ? 'note' : 'ingredients' in item ? 'recipe' : 'document';
  const deleted = { ...item, deletedAt: Date.now() };
  await putItem(trashStore(kind), deleted, [], [], item);
  return { kind, item: deleted } as TrashEntry;
}

async function readTrash(database: IDBDatabase): Promise<TrashEntry[]> {
  const [recipes, documents, tasks, notes] = await Promise.all([
    requestResult(
      database.transaction(RECIPES_STORE).objectStore(RECIPES_STORE).getAll(),
    ) as Promise<Recipe[]>,
    requestResult(
      database.transaction(DOCUMENTS_STORE).objectStore(DOCUMENTS_STORE).getAll(),
    ) as Promise<DocumentItem[]>,
    requestResult(database.transaction(TASKS_STORE).objectStore(TASKS_STORE).getAll()) as Promise<
      TaskItem[]
    >,
    requestResult(database.transaction(NOTES_STORE).objectStore(NOTES_STORE).getAll()) as Promise<
      NoteEntry[]
    >,
  ]);
  return collectTrash({ recipes, documents, tasks, notes });
}
function collectTrash({ recipes, documents, tasks, notes }: AppData): TrashEntry[] {
  return [
    ...recipes
      .filter((item): item is Recipe & { deletedAt: number } => typeof item.deletedAt === 'number')
      .map((item) => ({ kind: 'recipe' as const, item })),
    ...documents
      .filter(
        (item): item is DocumentItem & { deletedAt: number } => typeof item.deletedAt === 'number',
      )
      .map((item) => ({ kind: 'document' as const, item })),
    ...tasks
      .filter(
        (item): item is TaskItem & { deletedAt: number } => typeof item.deletedAt === 'number',
      )
      .map((item) => ({ kind: 'task' as const, item })),
    ...notes
      .filter(
        (item): item is NoteEntry & { deletedAt: number } => typeof item.deletedAt === 'number',
      )
      .map((item) => ({ kind: 'note' as const, item })),
  ].sort((a, b) => b.item.deletedAt - a.item.deletedAt);
}

async function permanentlyDeleteEntries(
  database: IDBDatabase,
  entries: TrashEntry[],
): Promise<void> {
  if (!entries.length) return;
  const removedRecordKeys = new Set(
    entries
      .filter((entry) => entry.kind !== 'task')
      .map((entry) => `${entry.kind}:${entry.item.id}`),
  );
  const deletedTaskIds = new Set(
    entries.filter((entry) => entry.kind === 'task').map((entry) => entry.item.id),
  );
  const transaction = database.transaction(backupStores, 'readwrite');
  // A stale trash view must never delete an item restored in another window.
  const current = await Promise.all(
    entries.map((entry) =>
      requestResult(transaction.objectStore(trashStore(entry.kind)).get(entry.item.id)),
    ),
  );
  current.forEach((item, i) => checkCurrent(item, entries[i].item));
  const tasks = removedRecordKeys.size
    ? await requestResult<TaskItem[]>(transaction.objectStore(TASKS_STORE).getAll())
    : [];
  const settings = transaction.objectStore(SETTINGS_STORE);
  const removed = new Set<string>();
  const taskStore = transaction.objectStore(TASKS_STORE);
  tasks
    .filter(
      (task) =>
        !deletedTaskIds.has(task.id) &&
        task.relatedRecord &&
        removedRecordKeys.has(`${task.relatedRecord.kind}:${task.relatedRecord.id}`),
    )
    .forEach((task) => taskStore.put({ ...task, relatedRecord: undefined }));
  entries.forEach((entry) => {
    transaction.objectStore(trashStore(entry.kind)).delete(entry.item.id);
    if (entry.kind === 'task') return;
    const id = entry.item.id;
    for (const file of allAttachments(entry.item)) removed.add(file.id);
    const draftKey = entry.kind === 'note' ? 'note:' + id : trashStore(entry.kind) + ':' + id + ':';
    settings.delete(EDITOR_DRAFT_PREFIX + draftKey);
    if (entry.kind === 'recipe') {
      const prefix = EDITOR_DRAFT_PREFIX + 'cooking:' + id + ':';
      settings.delete(prefix + 'new');
      for (const log of entry.item.cookingRecords ?? []) settings.delete(prefix + log.id);
    }
  });
  if (removed.size) await removeUnreferenced(transaction, removed);
  await complete(transaction);
  announceChange('records');
}

export async function restoreTrashEntry(entry: TrashEntry): Promise<void> {
  const { deletedAt: _deletedAt, ...restored } = entry.item;
  await putItem(
    trashStore(entry.kind),
    restored as Recipe | DocumentItem | TaskItem | NoteEntry,
    [],
    [],
    entry.item,
  );
}

export async function permanentlyDeleteTrashEntry(entry: TrashEntry): Promise<void> {
  const database = await openDatabase();
  try {
    await permanentlyDeleteEntries(database, [entry]);
  } finally {
    database.close();
  }
}

export async function emptyTrash(): Promise<void> {
  const database = await openDatabase();
  try {
    await permanentlyDeleteEntries(database, await readTrash(database));
  } finally {
    database.close();
  }
}

export async function clearAllData(): Promise<void> {
  await draftQueue.catch(() => undefined);
  const database = await openDatabase();
  const stores = [
    RECORDS_STORE,
    ATTACHMENTS_STORE,
    RECIPES_STORE,
    DOCUMENTS_STORE,
    TASKS_STORE,
    NOTES_STORE,
  ];
  const transaction = database.transaction([...stores, SETTINGS_STORE], 'readwrite');
  stores.forEach((store) => transaction.objectStore(store).clear());
  transaction.objectStore(SETTINGS_STORE).delete(editorRange());
  transaction.objectStore(SETTINGS_STORE).delete(BOOKMARKS_KEY);
  transaction.objectStore(SETTINGS_STORE).put(crypto.randomUUID(), IMPORT_EPOCH);
  transaction.objectStore(SETTINGS_STORE).put(crypto.randomUUID(), DRAFT_EPOCH);
  transaction.objectStore(SETTINGS_STORE).delete('pre-import-backup');
  transaction.objectStore(SETTINGS_STORE).delete('last-merge-removed');
  database.close();
  await complete(transaction);
  announceChange('reset');
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string';
}

function isOptionalBoolean(value: unknown): boolean {
  return value === undefined || typeof value === 'boolean';
}

function isOptionalFiniteNumber(value: unknown): boolean {
  return value === undefined || (typeof value === 'number' && Number.isFinite(value));
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isAttachment(value: unknown): boolean {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    !!value.id &&
    typeof value.name === 'string' &&
    typeof value.type === 'string'
  );
}

function isRelatedRecord(value: unknown): boolean {
  return (
    isObject(value) &&
    (value.kind === 'recipe' || value.kind === 'document') &&
    typeof value.id === 'string' &&
    !!value.id
  );
}

function hasValidContent(value: Record<string, unknown>): boolean {
  return (
    (value.tags === undefined || isStringArray(value.tags)) &&
    (value.attachments === undefined ||
      (Array.isArray(value.attachments) && value.attachments.every(isAttachment))) &&
    (value.steps === undefined ||
      (Array.isArray(value.steps) &&
        value.steps.every(
          (step) =>
            isObject(step) &&
            typeof step.id === 'string' &&
            !!step.id &&
            typeof step.text === 'string' &&
            Array.isArray(step.attachments) &&
            step.attachments.every(isAttachment),
        )))
  );
}

function isCookingRecord(value: unknown): boolean {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    !!value.id &&
    typeof value.date === 'string' &&
    typeof value.notes === 'string' &&
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt) &&
    Array.isArray(value.attachments) &&
    value.attachments.every(isAttachment)
  );
}

function isRecipe(value: unknown): value is Recipe {
  return (
    isObject(value) &&
    hasValidContent(value) &&
    typeof value.id === 'string' &&
    !!value.id &&
    typeof value.title === 'string' &&
    typeof value.notes === 'string' &&
    isStringArray(value.ingredients) &&
    typeof value.category === 'string' &&
    typeof value.date === 'string' &&
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt) &&
    isOptionalBoolean(value.favorite) &&
    isOptionalString(value.coverId) &&
    isOptionalString(value.attachmentName) &&
    isOptionalBoolean(value.hasFile) &&
    isOptionalFiniteNumber(value.deletedAt) &&
    (value.cookingRecords === undefined ||
      (Array.isArray(value.cookingRecords) && value.cookingRecords.every(isCookingRecord)))
  );
}

function isDocument(value: unknown): value is DocumentItem {
  return (
    isObject(value) &&
    hasValidContent(value) &&
    typeof value.id === 'string' &&
    !!value.id &&
    typeof value.title === 'string' &&
    typeof value.description === 'string' &&
    typeof value.category === 'string' &&
    typeof value.important === 'boolean' &&
    isOptionalBoolean(value.pinned) &&
    isOptionalBoolean(value.masked) &&
    validWarranty(value.warranty) &&
    typeof value.date === 'string' &&
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt) &&
    isOptionalString(value.expiryDate) &&
    isOptionalString(value.ocrText) &&
    isOptionalString(value.attachmentName) &&
    isOptionalBoolean(value.hasFile) &&
    isOptionalBoolean(value.isImage) &&
    isOptionalFiniteNumber(value.deletedAt)
  );
}

function isTask(value: unknown): value is TaskItem {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    !!value.id &&
    typeof value.title === 'string' &&
    typeof value.notes === 'string' &&
    typeof value.category === 'string' &&
    (value.tags === undefined || isStringArray(value.tags)) &&
    ['普通', '重要', '紧急'].includes(String(value.priority)) &&
    (value.repeat === undefined ||
      ['不重复', '每天', '每周', '每月', '自定义'].includes(String(value.repeat))) &&
    (value.repeatInterval === undefined ||
      (typeof value.repeatInterval === 'number' &&
        Number.isInteger(value.repeatInterval) &&
        value.repeatInterval >= 1)) &&
    (value.repeatUnit === undefined || ['天', '周', '月'].includes(String(value.repeatUnit))) &&
    (value.repeatWeekdays === undefined ||
      (Array.isArray(value.repeatWeekdays) &&
        value.repeatWeekdays.every(
          (day) => typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6,
        ) &&
        new Set(value.repeatWeekdays).size === value.repeatWeekdays.length)) &&
    (value.repeatMonthDay === undefined ||
      (typeof value.repeatMonthDay === 'number' &&
        Number.isInteger(value.repeatMonthDay) &&
        value.repeatMonthDay >= 1 &&
        value.repeatMonthDay <= 31)) &&
    isOptionalString(value.repeatEndDate) &&
    isOptionalString(value.repeatAnchorDate) &&
    (value.overduePolicy === undefined ||
      ['按原计划顺延', '从完成日期顺延'].includes(String(value.overduePolicy))) &&
    typeof value.completed === 'boolean' &&
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt) &&
    isOptionalString(value.dueDate) &&
    (value.completedAt === undefined ||
      (typeof value.completedAt === 'number' && Number.isFinite(value.completedAt))) &&
    isOptionalBoolean(value.skipped) &&
    isOptionalString(value.generatedFromTaskId) &&
    (value.relatedRecord === undefined || isRelatedRecord(value.relatedRecord)) &&
    isOptionalFiniteNumber(value.deletedAt)
  );
}

function isNote(value: unknown): value is NoteEntry {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    !!value.id &&
    typeof value.title === 'string' &&
    typeof value.content === 'string' &&
    ['开心', '平静', '低落', '焦虑', '生气'].includes(String(value.mood)) &&
    (value.entryDate === undefined ||
      (typeof value.entryDate === 'string' && daysFromDate(value.entryDate) !== undefined)) &&
    isOptionalString(value.place) &&
    isOptionalString(value.weather) &&
    isOptionalBoolean(value.favorite) &&
    (value.tags === undefined || isStringArray(value.tags)) &&
    (value.audio === undefined ||
      (isObject(value.audio) &&
        isAttachment(value.audio) &&
        isOptionalFiniteNumber(value.audio.seconds))) &&
    (value.photos === undefined ||
      (Array.isArray(value.photos) &&
        value.photos.every((file) => isAttachment(file) && file.type.startsWith('image/')))) &&
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt) &&
    isOptionalFiniteNumber(value.updatedAt) &&
    isOptionalFiniteNumber(value.deletedAt)
  );
}

function isBackupFile(value: unknown): value is BackupFile {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    !!value.id &&
    typeof value.name === 'string' &&
    typeof value.type === 'string' &&
    typeof value.data === 'string' &&
    // 避免按四字符分组重复匹配，大附件会耗尽正则引擎的栈。
    value.data.length % 4 === 0 &&
    /^[A-Za-z0-9+/]*={0,2}$/.test(value.data)
  );
}

function hasUniqueIds(items: Array<{ id: string }>): boolean {
  return new Set(items.map((item) => item.id)).size === items.length;
}

export function parseBackup(value: unknown): LifeManualBackup {
  if (!isObject(value)) throw new Error('备份内容不是有效对象');
  if (isVaultBackup(value))
    throw new Error('这是密码本的单独备份。请在「资料 → 密码本」中选择「从密码本备份恢复」。');
  if (value.version === undefined) throw new Error('请选择生活手册导出的 JSON 备份文件');
  if (![1, 2, 3, 4, CURRENT_BACKUP_VERSION].includes(Number(value.version)))
    throw new Error(`不支持的备份版本：${String(value.version)}`);
  if (typeof value.exportedAt !== 'string' || !Number.isFinite(Date.parse(value.exportedAt)))
    throw new Error('备份导出时间无效');
  if (!Array.isArray(value.recipes) || !value.recipes.every(isRecipe))
    throw new Error('菜谱数据结构不完整');
  if (!Array.isArray(value.documents) || !value.documents.every(isDocument))
    throw new Error('资料数据结构不完整');
  if (!Array.isArray(value.tasks) || !value.tasks.every(isTask))
    throw new Error('待办数据结构不完整');
  for (const group of groups) {
    const items = value[group];
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      if (!isObject(item)) continue;
      const dates = [
        item.createdAt,
        item.updatedAt,
        item.deletedAt,
        item.completedAt,
        ...(Array.isArray(item.cookingRecords) ? item.cookingRecords.map((r) => r?.createdAt) : []),
      ];
      if (dates.some((date) => typeof date === 'number' && !validTimestamp(date)))
        throw new Error('记录「' + String(item.title ?? item.id) + '」的时间无效，未导入');
    }
  }
  const personal =
    Number(value.version) === CURRENT_BACKUP_VERSION ? parsePersonal(value.personal) : undefined;
  const notes = value.notes === undefined && !personal ? [] : value.notes;
  if (!Array.isArray(notes) || !notes.every(isNote)) throw new Error('随记数据结构不完整');
  if (!Array.isArray(value.attachments) || !value.attachments.every(isBackupFile))
    throw new Error('附件数据结构或编码无效');
  if (
    !hasUniqueIds(value.recipes) ||
    !hasUniqueIds(value.documents) ||
    !hasUniqueIds(value.tasks) ||
    !hasUniqueIds(notes) ||
    !hasUniqueIds(value.attachments)
  )
    throw new Error('备份中存在重复的数据 ID');
  const availableAttachmentIds = new Set(value.attachments.map((file) => file.id));
  const referencedAttachmentIds = new Set([
    ...value.recipes.flatMap(attachmentIds),
    ...value.documents.flatMap(attachmentIds),
    ...notes.flatMap(noteAttachments).map((file) => file.id),
    ...(personal?.drafts ?? []).flatMap(draftAttachments).map((file) => file.id),
  ]);
  if ([...referencedAttachmentIds].some((id) => !availableAttachmentIds.has(id)))
    throw new Error('备份缺少记录所引用的附件');
  return {
    version: personal ? CURRENT_BACKUP_VERSION : 4,
    ...(personal ? { personal } : {}),
    exportedAt: value.exportedAt,
    recipes: value.recipes,
    documents: value.documents,
    tasks: value.tasks,
    notes,
    attachments: value.attachments.filter((file) => referencedAttachmentIds.has(file.id)),
  };
}

function attachmentNames(
  items: Array<Recipe | DocumentItem>,
  notes: NoteEntry[],
): Map<string, string> {
  return new Map([...items, ...notes].flatMap(allAttachments).map((file) => [file.id, file.name]));
}

const backupStores = [...groups, ATTACHMENTS_STORE, SETTINGS_STORE];
async function readRecords(tx: IDBTransaction): Promise<AppData> {
  const [recipes, documents, notes, tasks] = await Promise.all(
    groups.map((group) => requestResult(tx.objectStore(group).getAll())),
  );
  return { recipes, documents, notes, tasks };
}

// Record changes and the last-reference check share one write transaction.
type DraftFiles = {
  value?: {
    files?: Attachment[];
    photos?: Attachment[];
    steps?: { attachments: Attachment[] }[];
    audio?: Attachment;
  };
};
async function liveFileIds(tx: IDBTransaction, records = readRecords(tx)) {
  const settings = tx.objectStore(SETTINGS_STORE);
  const [data, drafts] = await Promise.all([
    records,
    requestResult<DraftFiles[]>(settings.getAll(editorRange())),
  ]);
  return referencedFileIds(data, drafts);
}
export function referencedFileIds(data: AppData, drafts: DraftFiles[]) {
  const refs = new Set(
    [...data.recipes, ...data.documents, ...data.notes].flatMap(allAttachments).map((f) => f.id),
  );
  for (const draft of drafts) {
    const value = draft?.value;
    if (!value) continue;
    for (const file of [
      ...(value.files ?? []),
      ...(value.photos ?? []),
      ...(value.steps ?? []).flatMap((step) => step.attachments),
      value.audio,
    ])
      if (file?.id) refs.add(file.id);
  }
  return refs;
}
async function removeUnreferenced(tx: IDBTransaction, ids: Iterable<string>) {
  const refs = await liveFileIds(tx);
  const store = tx.objectStore(ATTACHMENTS_STORE);
  for (const id of ids) if (!refs.has(id)) store.delete(id);
}

export type UnusedFile = { id: string; name: string; size: number; type: string; modified: number };
function describeFile(id: string, file: Blob): UnusedFile {
  return {
    id,
    name: file instanceof File ? file.name : '附件',
    size: file.size,
    type: file.type,
    modified: file instanceof File ? file.lastModified : 0,
  };
}
export async function cleanupFiles(files: UnusedFile[], epoch: string | undefined) {
  const db = await openDatabase();
  const tx = db.transaction(backupStores, 'readwrite');
  db.close();
  const store = tx.objectStore(ATTACHMENTS_STORE);
  const [refs, current, blobs] = await Promise.all([
    liveFileIds(tx),
    requestResult(tx.objectStore(SETTINGS_STORE).get(IMPORT_EPOCH)),
    Promise.all(files.map((f) => requestResult<Blob | undefined>(store.get(f.id)))),
  ]);
  if (
    current !== epoch ||
    files.some(
      (f, i) =>
        refs.has(f.id) || !blobs[i] || signature(describeFile(f.id, blobs[i]!)) !== signature(f),
    )
  )
    throw new Error('附件已发生变化，请重新查看后再清理');
  for (const f of files) store.delete(f.id);
  await complete(tx);
}

export async function storageUsage() {
  const db = await openDatabase();
  const tx = db.transaction(backupStores);
  const metadata: UnusedFile[] = [];
  db.close();
  const sizes = new Map<string, number>();
  // Use Blob metadata only. Never decode images or allocate base64 strings for this view.
  const scan = new Promise<void>((resolve, reject) => {
    const request = tx.objectStore(ATTACHMENTS_STORE).openCursor();
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve();
        return;
      }
      sizes.set(String(cursor.key), cursor.value.size);
      metadata.push(describeFile(String(cursor.key), cursor.value));
      cursor.continue();
    };
  });
  const records = readRecords(tx);
  const [data, refs, epoch, fromMerge] = await Promise.all([
    records,
    liveFileIds(tx, records),
    requestResult<string | undefined>(tx.objectStore(SETTINGS_STORE).get(IMPORT_EPOCH)),
    requestResult<string[] | undefined>(tx.objectStore(SETTINGS_STORE).get('last-merge-removed')),
    scan,
  ]);
  return {
    ...summarizeUsage(data, sizes),
    epoch,
    fromMerge: new Set(fromMerge),
    unused: metadata.filter((f) => !refs.has(f.id)),
  };
}

async function readEditors(tx: IDBTransaction): Promise<EditorData> {
  const store = tx.objectStore(SETTINGS_STORE);
  const range = editorRange();
  const [keys, values, bookmarks] = await Promise.all([
    requestResult(store.getAllKeys(range)),
    requestResult(store.getAll(range)),
    requestResult<Bookmark[] | undefined>(store.get(BOOKMARKS_KEY)),
  ]);
  const result: EditorData = { drafts: [], shopping: null, bookmarks: bookmarks ?? [] };
  keys.forEach((raw, i) => {
    const key = String(raw).slice(EDITOR_DRAFT_PREFIX.length);
    if (key === SHOPPING_LIST_KEY) result.shopping = values[i];
    else result.drafts.push({ ...values[i], key });
  });
  return result;
}

// One transaction gives the preview a consistent view, including trashed records.
async function readSource(compare?: LifeManualBackup) {
  await draftQueue.catch(() => undefined);
  const database = await openDatabase();
  const tx = database.transaction(backupStores);
  database.close();
  const [records, epoch, stored] = await Promise.all([
    readRecords(tx),
    requestResult(tx.objectStore(SETTINGS_STORE).get(IMPORT_EPOCH)),
    readEditors(tx),
  ]);
  const { editors, pending } = extractFiles(stored);
  const names = attachmentNames([...records.recipes, ...records.documents], records.notes);
  if (!compare) {
    for (const draft of editors.drafts) {
      for (const file of draftAttachments(draft)) {
        if (!names.has(file.id)) names.set(file.id, file.name);
      }
    }
  }
  const store = tx.objectStore(ATTACHMENTS_STORE);
  const compareIds = compare && new Set(compare.attachments.map((file) => file.id));
  const results = await Promise.all(
    [...names]
      .filter(([id]) => !compareIds || compareIds.has(id))
      .map(async ([id, name]) => {
        const file =
          (!compare && pending.get(id)) || (await requestResult<Blob | undefined>(store.get(id)));
        if (!file) return undefined;
        return { id, name: name || '附件', type: file.type, blob: file };
      }),
  );
  const files = results.filter((file): file is SourceFile => !!file);
  const header = {
    version: 4 as const,
    exportedAt: new Date().toISOString(),
    ...records,
  };
  return { files, header, epoch, editors };
}

export async function readSnapshot(compare: LifeManualBackup, progress?: Progress) {
  if (compare.personal) await verifyVault(compare.personal.vault);
  const { header, files, epoch, editors } = await readSource(compare);
  const preferences = compare.personal ? readPreferences() : undefined;
  const vault = compare.personal?.vault ? await readVault() : null;
  const attachments: BackupFile[] = [];
  for (const [index, { blob, ...info }] of files.entries()) {
    const parts: string[] = [];
    await encodeFile(blob, (data) => parts.push(data));
    attachments.push({ ...info, data: parts.join('') });
    progress?.(index + 1, files.length);
  }
  return { backup: { ...header, attachments }, epoch, editors, preferences, vault };
}

export async function exportBackup(progress?: Progress) {
  const { header: records, files, editors } = await readSource();
  const personal = {
    ...editors,
    preferences: readPreferences(),
    vault: await packVault(await readVault()),
  };
  const header = { ...records, version: CURRENT_BACKUP_VERSION as 5, personal };
  // Validate all records and references before encoding. Data is generated from source Blobs.
  parseBackup({
    ...header,
    attachments: files.map(({ id, name, type }) => ({ id, name, type, data: '' })),
  });
  return backupBlob(header, files, progress);
}

// Restore unsaved files as pending File objects, not as committed attachments.
// Give them fresh IDs so saving an imported draft cannot overwrite a local file.
function attachDraftFiles(draft: Draft, files: Map<string, File>, committed: Set<string>) {
  for (const ref of draftAttachments(draft)) {
    if (ref.file || (committed.has(ref.id) && ref !== draft.value.audio)) continue;
    const file = files.get(ref.id);
    if (!file) throw new Error('草稿缺少关联附件');
    ref.file = file;
    const id = crypto.randomUUID();
    if (draft.value.coverId === ref.id) draft.value.coverId = id;
    ref.id = id;
  }
}

async function keepDraftFiles(tx: IDBTransaction, drafts: Draft[]) {
  const store = tx.objectStore(ATTACHMENTS_STORE);
  await Promise.all(
    drafts.map(async (draft) => {
      const files = new Map<string, File>();
      await Promise.all(
        draftAttachments(draft).map(async (ref) => {
          if (ref.file) return;
          const data = await requestResult<Blob | undefined>(store.get(ref.id));
          if (data) files.set(ref.id, new File([data], ref.name, { type: data.type }));
        }),
      );
      attachDraftFiles(draft, files, new Set());
    }),
  );
}

export async function importBackup(
  incoming: LifeManualBackup,
  snapshot: Awaited<ReturnType<typeof readSnapshot>>,
  options: ImportOptions,
  progress?: Progress,
): Promise<string | undefined> {
  const extra = incoming.personal;
  const replace = options.mode === 'replace';
  const ciphertext = extra?.vault?.ciphertext;
  const restoreVault =
    !!ciphertext && ciphertext !== snapshot.vault && (options.restoreVault ?? !snapshot.vault);
  if (restoreVault && snapshot.vault) {
    if (!options.verifyVaultPasswords) throw new Error('替换密码本前请验证主密码');
    await options.verifyVaultPasswords();
  }
  const planned = planImport(snapshot.backup, incoming, options);
  const recordIds = new Set(
    attachmentNames([...planned.recipes, ...planned.documents], planned.notes).keys(),
  );
  const backup = {
    ...planned,
    attachments: planned.attachments.filter((f) => recordIds.has(f.id)),
  };
  const localKeys = new Set(snapshot.editors.drafts.map((d) => d.key));
  const drafts = structuredClone(
    (extra?.drafts ?? []).filter((d) => (replace ? !options.keepDrafts : !localKeys.has(d.key))),
  );
  const shopping =
    extra?.shopping && (replace ? !options.keepShopping : !snapshot.editors.shopping)
      ? extra.shopping
      : null;
  const needed = new Set(drafts.flatMap(draftAttachments).map((f) => f.id));
  const included = new Map(backup.attachments.map((f) => [f.id, f]));
  for (const f of incoming.attachments) if (needed.has(f.id)) included.set(f.id, f);
  const files = await decodeFiles([...included.values()], progress);
  const decoded = new Map(files.map((f) => [f.id, f.value]));
  for (const draft of drafts) attachDraftFiles(draft, decoded, recordIds);
  if (restoreVault && (await readVault()) !== snapshot.vault)
    throw new Error('本机密码本已改变，请重新导入');
  await draftQueue.catch(() => undefined);
  const database = await openDatabase();
  const tx = database.transaction(backupStores, 'readwrite');
  database.close();
  const done = complete(tx);
  let preferencesWritten = false;
  try {
    const settings = tx.objectStore(SETTINGS_STORE);
    const [current, epoch, local] = await Promise.all([
      readRecords(tx),
      requestResult(settings.get(IMPORT_EPOCH)),
      readEditors(tx),
    ]);
    if (
      epoch !== snapshot.epoch ||
      signature(extractFiles(local).editors) !== signature(snapshot.editors) ||
      groups.some((group) => signature(current[group]) !== signature(snapshot.backup[group]))
    )
      throw new Error('预览期间本机记录有变化，请重新选择备份并核对');
    if (replace) {
      if (options.keepDrafts) await keepDraftFiles(tx, local.drafts);
      for (const group of [...groups, ATTACHMENTS_STORE]) tx.objectStore(group).clear();
      settings.put(crypto.randomUUID(), DRAFT_EPOCH);
      for (const d of local.drafts) settings.delete(EDITOR_DRAFT_PREFIX + d.key);
      if (!options.keepShopping) settings.delete(EDITOR_DRAFT_PREFIX + SHOPPING_LIST_KEY);
      if (options.keepDrafts) drafts.push(...local.drafts);
    }
    for (const { key, ...draft } of drafts)
      settings.put({ ...draft, token: crypto.randomUUID() }, EDITOR_DRAFT_PREFIX + key);
    // Legacy backups omit this field, so even replace must preserve local bookmarks.
    if (extra?.bookmarks) {
      const localBookmarks = local.bookmarks ?? [];
      settings.put(
        replace
          ? extra.bookmarks
          : [...localBookmarks, ...newBookmarks(localBookmarks, extra.bookmarks)],
        BOOKMARKS_KEY,
      );
    }
    if (shopping)
      settings.put(
        { ...shopping, token: crypto.randomUUID() },
        EDITOR_DRAFT_PREFIX + SHOPPING_LIST_KEY,
      );
    if (options.mode === 'merge') {
      const removed = new Set<string>();
      for (const group of ['recipes', 'documents', 'notes'] as const) {
        const prior = new Map<string, Recipe | DocumentItem | NoteEntry>(
          current[group].map((item) => [item.id, item] as const),
        );
        for (const item of backup[group]) {
          const before = prior.get(item.id);
          if (before) for (const f of allAttachments(before)) removed.add(f.id);
        }
      }
      settings.put([...removed], 'last-merge-removed');
    } else settings.delete('last-merge-removed');
    settings.put(crypto.randomUUID(), IMPORT_EPOCH);
    settings.delete('pre-import-backup');
    for (const group of groups) for (const item of backup[group]) tx.objectStore(group).put(item);
    const attachments = tx.objectStore(ATTACHMENTS_STORE);
    for (const file of files) if (recordIds.has(file.id)) attachments.put(file.value, file.id);
    // Verify before commit: IndexedDB can still roll back records, drafts and files together.
    const checks = ([...groups, ATTACHMENTS_STORE] as const).map(async (group) => {
      const keys = new Set(await requestResult(tx.objectStore(group).getAllKeys()));
      const entries = backup[group];
      return (
        entries.every((item) => keys.has(item.id)) &&
        (options.mode !== 'replace' || keys.size === entries.length)
      );
    });
    if (!(await Promise.all(checks)).every(Boolean)) throw new Error('导入结果校验失败');
    if (extra && snapshot.preferences) {
      if (signature(readPreferences()) !== signature(snapshot.preferences))
        throw new Error('预览期间个人偏好或历史记录有变化，请重新选择备份');
      preferencesWritten = true;
      writePreferences(
        replace ? extra.preferences : mergePreferences(snapshot.preferences, extra.preferences),
      );
    }
    await done;
    if (shopping) announceChange('shopping');
    announceChange(options.mode === 'replace' ? 'reset' : 'records');
  } catch (error) {
    try {
      tx.abort();
    } catch {
      /* Already aborted by IndexedDB. */
    }
    await done.catch(() => undefined);
    if (preferencesWritten && snapshot.preferences) writePreferences(snapshot.preferences);
    throw error;
  }
  // A separate IndexedDB database cannot share the handbook write transaction.
  // Only touch it after the handbook commits, never overwriting a concurrent change.
  if (restoreVault) {
    try {
      await writeVault(snapshot.vault, ciphertext, true);
    } catch {
      return '手册已恢复，但密码本写入失败。本机密码本未被覆盖，请检查空间或其他窗口的更改后重新导入。';
    }
  }
}

export async function getAttachmentBlob(id: string): Promise<Blob | undefined> {
  const database = await openDatabase();
  const request = database.transaction(ATTACHMENTS_STORE).objectStore(ATTACHMENTS_STORE).get(id);
  database.close();
  return requestResult<Blob | undefined>(request);
}

export async function getAttachmentUrl(id: string): Promise<string | undefined> {
  const file = await getAttachmentBlob(id);
  return file ? URL.createObjectURL(file) : undefined;
}

export async function getAttachmentFiles(items: Attachment[]): Promise<PendingAttachment[]> {
  const database = await openDatabase();
  const store = database.transaction(ATTACHMENTS_STORE).objectStore(ATTACHMENTS_STORE);
  const files = await Promise.all(
    items.map(async (item) => {
      const blob = (await requestResult(store.get(item.id))) as Blob | undefined;
      if (!blob) return undefined;
      const file =
        blob instanceof File ? blob : new File([blob], item.name, { type: item.type || blob.type });
      return { ...item, file };
    }),
  );
  database.close();
  return files.filter((file): file is PendingAttachment => file !== undefined);
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
