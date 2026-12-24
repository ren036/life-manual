import { isTrashExpired } from '../dataSafety';
import { allAttachments, attachmentIds, recordAttachments, noteAttachments } from '../attachments';
import type { AppData, Attachment, DocumentItem, Recipe, NoteEntry, TaskItem } from '../types';
import { signature } from './revisions';
import { draftAttachments, type PersonalBackup } from './personalBackup';

export interface BackupFile extends Attachment {
  data: string;
}
export interface LifeManualBackup extends AppData {
  version: 4 | 5;
  personal?: PersonalBackup;
  exportedAt: string;
  attachments: BackupFile[];
}

export const groups = ['recipes', 'documents', 'notes', 'tasks'] as const;
type Group = (typeof groups)[number];
export type BackupItem = Recipe | DocumentItem | NoteEntry | TaskItem;
export type Decision = 'local' | 'backup' | 'both';
export type ImportOptions = {
  mode: 'merge' | 'replace';
  choices: Map<string, Decision>;
  keepDrafts: boolean;
  keepShopping: boolean;
  renewExpired?: boolean;
  restoreVault?: boolean;
  verifyVaultPasswords?: () => Promise<void>;
};
const labels = { recipes: '菜谱', documents: '资料', notes: '随记', tasks: '待办' };
function key(group: Group, id: string) {
  return group + ':' + id;
}
function refs(group: Group, item: BackupItem) {
  return group === 'tasks'
    ? []
    : group === 'notes'
      ? noteAttachments(item as NoteEntry).map((f) => f.id)
      : attachmentIds(item as Recipe | DocumentItem);
}
export function previewMerge(local: LifeManualBackup, incoming: LifeManualBackup) {
  const files = new Map(local.attachments.map((file) => [file.id, file]));
  const differentFiles = new Set(
    incoming.attachments
      .filter((file) => {
        const existing = files.get(file.id);
        return !existing || existing.type !== file.type || existing.data !== file.data;
      })
      .map((file) => file.id),
  );
  const conflicts = new Map<string, { kind: string; local: BackupItem; backup: BackupItem }>();
  const identical = new Set<string>();
  let added = 0;
  for (const group of groups) {
    const current = new Map<string, BackupItem>(local[group].map((item) => [item.id, item]));
    for (const item of incoming[group]) {
      const previous = current.get(item.id);
      if (!previous) added++;
      else if (
        signature(previous) === signature(item) &&
        !refs(group, item).some((id) => differentFiles.has(id))
      )
        identical.add(key(group, item.id));
      else
        conflicts.set(key(group, item.id), { kind: labels[group], local: previous, backup: item });
    }
  }
  return { added, identical, conflicts, differentFiles };
}

// Return only the records and files to write. Copies own their attachments so deleting
// or editing one version never removes photos, step images or audio from the other.
export function planImport(
  local: LifeManualBackup,
  incoming: LifeManualBackup,
  options: ImportOptions,
): LifeManualBackup {
  if (options.mode === 'replace') return incoming;
  const { conflicts, identical, differentFiles } = previewMerge(local, incoming);
  const files = new Map(incoming.attachments.map((file) => [file.id, file]));
  const localFiles = new Set(local.attachments.map((file) => file.id));
  const used = new Set<string>();
  for (const group of groups) {
    for (const item of local[group]) {
      if (
        options.choices.get(key(group, item.id)) !== 'backup' ||
        !conflicts.has(key(group, item.id))
      ) {
        for (const id of refs(group, item)) used.add(id);
      }
    }
  }
  const newIds = new Map<string, string>();
  const output: LifeManualBackup = {
    ...incoming,
    recipes: [],
    documents: [],
    tasks: [],
    notes: [],
    attachments: [],
  };
  for (const group of groups) {
    for (const item of incoming[group]) {
      const k = key(group, item.id);
      const choice = conflicts.has(k) ? (options.choices.get(k) ?? 'local') : 'backup';
      if (identical.has(k) || choice === 'local') continue;
      const copy = choice === 'both';
      const next = structuredClone(item);
      if (copy) {
        next.id = crypto.randomUUID();
        next.title += '（备份副本）';
        newIds.set(k, next.id);
      }
      const mapped = new Map<string, string>();
      function link(file: Attachment): Attachment {
        const original = files.get(file.id);
        if (!original) throw new Error('备份缺少附件');
        let id = mapped.get(file.id);
        if (!id) {
          id =
            copy || used.has(file.id) || (differentFiles.has(file.id) && localFiles.has(file.id))
              ? crypto.randomUUID()
              : file.id;
          mapped.set(file.id, id);
          used.add(id);
          output.attachments.push({ ...original, id });
        }
        return { ...file, id };
      }
      if (group === 'recipes' || group === 'documents') {
        const record = next as Recipe | DocumentItem;
        // Legacy attachments use the original record ID as their storage key.
        const attachments = recordAttachments(item as Recipe | DocumentItem);
        if (attachments.length) record.attachments = attachments.map(link);
        for (const step of record.steps ?? []) step.attachments = step.attachments.map(link);
        if ('ingredients' in record) {
          if (record.coverId) record.coverId = mapped.get(record.coverId) ?? record.coverId;
          for (const entry of record.cookingRecords ?? [])
            entry.attachments = entry.attachments.map(link);
        }
      } else if (group === 'notes') {
        const note = next as NoteEntry;
        if (note.photos) note.photos = note.photos.map(link);
        if (note.audio) note.audio = link(note.audio);
      } else {
        const task = next as TaskItem;
        const ref = task.relatedRecord;
        if (ref)
          ref.id =
            newIds.get(key(ref.kind === 'recipe' ? 'recipes' : 'documents', ref.id)) ?? ref.id;
      }
      (output[group] as BackupItem[]).push(next);
    }
  }
  for (const task of output.tasks)
    if (task.generatedFromTaskId)
      task.generatedFromTaskId =
        newIds.get(key('tasks', task.generatedFromTaskId)) ?? task.generatedFromTaskId;
  return output;
}

export function prepareTrash(source: LifeManualBackup, now: number, renew: boolean) {
  const expired = (item: BackupItem) =>
    item.deletedAt !== undefined && isTrashExpired(item.deletedAt, now);
  const count = groups.reduce((sum, g) => sum + source[g].filter(expired).length, 0);
  if (!count) return { backup: source, count };
  const keep = <T extends BackupItem>(items: T[]) =>
    items
      .filter((item) => renew || !expired(item))
      .map((item) => (expired(item) ? { ...item, deletedAt: now } : item));
  const backup = {
    ...source,
    recipes: keep(source.recipes),
    documents: keep(source.documents),
    tasks: keep(source.tasks),
    notes: keep(source.notes),
  };
  const used = new Set<string>();
  for (const group of groups)
    for (const item of backup[group]) for (const id of refs(group, item)) used.add(id);
  for (const draft of backup.personal?.drafts ?? [])
    for (const file of draftAttachments(draft)) used.add(file.id);
  backup.attachments = source.attachments.filter((f) => used.has(f.id));
  return { backup, count };
}
const fieldNames: Record<string, string> = {
  title: '标题',
  createdAt: '创建时间',
  updatedAt: '修改时间',
  deletedAt: '回收站状态',
  ingredients: '食材',
  category: '分类',
  tags: '标签',
  notes: '备注',
  description: '说明',
  ocrText: '识别文字',
  content: '正文',
  mood: '心情',
  entryDate: '随记日期',
  place: '地点',
  weather: '天气',
  expiryDate: '到期日',
  important: '重要标记',
  pinned: '常用置顶',
  masked: '隐私遮挡',
  warranty: '购买与保修',
  favorite: '收藏',
  audio: '录音',
  coverId: '封面',
  attachments: '附件',
  cookingRecords: '下厨记录',
  photos: '照片',
  dueDate: '截止日',
  completed: '完成状态',
};
export function privateConflict(a: BackupItem, b: BackupItem) {
  return !!(('masked' in a && a.masked) || ('masked' in b && b.masked));
}
export function conflictChanges(local: BackupItem, other: BackupItem, different: Set<string>) {
  const result: { label: string; before: string; after: string }[] = [];
  const display = (v: unknown): string => {
    if (v === undefined || v === null || v === '') return '无';
    if (typeof v === 'boolean') return v ? '是' : '否';
    if (Array.isArray(v)) return v.length ? v.length + ' 项 · ' + v.map(display).join('、') : '无';
    if (typeof v === 'object') {
      const file = v as {
        name?: string;
        date?: string;
        notes?: string;
        attachments?: Attachment[];
        text?: string;
      };
      return (
        file.name ??
        ([file.date, file.notes, file.text, file.attachments?.map((f) => f.name).join('、')]
          .filter(Boolean)
          .join(' ') ||
          JSON.stringify(v))
      );
    }
    return String(v);
  };
  const add = (label: string, a: unknown, b: unknown) => {
    if (signature(a) === signature(b)) return;
    const readable = (v: unknown) =>
      typeof v === 'number' && ['创建时间', '修改时间', '回收站状态'].includes(label)
        ? new Date(v).toLocaleString('zh-CN')
        : display(v);
    let before = readable(a),
      after = readable(b);
    if (before === after) {
      before = JSON.stringify(a) ?? '无';
      after = JSON.stringify(b) ?? '无';
    }
    result.push({ label, before, after });
  };
  const a = local as unknown as Record<string, unknown>,
    b = other as unknown as Record<string, unknown>;
  for (const field of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (field === 'steps') {
      const one = (a.steps ?? []) as unknown[],
        two = (b.steps ?? []) as unknown[];
      for (let i = 0; i < Math.max(one.length, two.length); i++)
        add('第 ' + (i + 1) + ' 步', one[i], two[i]);
    } else add(fieldNames[field] ?? field, a[field], b[field]);
  }
  if (!('completed' in other) && !('completed' in local)) {
    const prior = new Map(allAttachments(local).map((f) => [f.id, f.name]));
    for (const file of allAttachments(other))
      if (different.has(file.id) && prior.has(file.id))
        result.push({
          label: '附件内容',
          before: prior.get(file.id) + '（本机版）',
          after: file.name + '（备份版）',
        });
  }
  if (privateConflict(local, other)) {
    return result.map((change) =>
      ['标题', '分类', '隐私遮挡', '常用置顶', '重要标记'].includes(change.label)
        ? change
        : { label: change.label, before: '预览已隐藏', after: '预览已隐藏' },
    );
  }
  return result;
}
