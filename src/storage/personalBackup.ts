import type { DraftAttachment } from '../types';
import { parseBookmarks, type Bookmark } from '../bookmarks';
import type { StoredDraft } from './revisions';
import type { GroceryList } from '../shoppingList';
import {
  personalKeys,
  themeKey,
  photoPlanKey,
  recentDocumentKey,
  recentPhotoKey,
  searchKeys,
} from '../preferences';
import type { PlanItem } from '../photoPractice';
import { vaultChecksum } from '../vault';

export const SHOPPING_LIST_KEY = 'shopping-list-v1';
export const draftPrefix = 'editor-draft:';
type Fields = {
  files?: DraftAttachment[];
  photos?: DraftAttachment[];
  steps?: { attachments: DraftAttachment[] }[];
  audio?: DraftAttachment | null;
  coverId?: string;
};
export type Draft = StoredDraft<Fields> & { key: string };
export type EditorData = { drafts: Draft[]; shopping: GroceryList | null; bookmarks?: Bookmark[] };
export type Preferences = Record<string, string[] | PlanItem[] | 'light' | 'dark' | 'auto'>;
export interface PersonalBackup extends EditorData {
  preferences: Preferences;
  vault: { ciphertext: string; checksum: string } | null;
}

export async function packVault(ciphertext: string | null) {
  return ciphertext === null ? null : { ciphertext, checksum: await vaultChecksum(ciphertext) };
}
export async function verifyVault(vault: PersonalBackup['vault']) {
  if (vault && (await vaultChecksum(vault.ciphertext)) !== vault.checksum)
    throw new Error('密码本备份校验失败，文件可能已损坏');
}

export function draftAttachments(draft: Draft) {
  const { files, photos, steps, audio } = draft.value;
  return [
    ...(files ?? []),
    ...(photos ?? []),
    ...(steps ?? []).flatMap((s) => s.attachments),
    ...(audio ? [audio] : []),
  ];
}

// File objects are structured-cloned by IndexedDB but turn into {} in JSON.
// Keep one binary stream per attachment ID, including unsaved photos and recordings.
export function extractFiles(editors: EditorData) {
  const pending = new Map<string, Blob>();
  const copy = structuredClone(editors);
  for (const draft of copy.drafts) {
    for (const ref of draftAttachments(draft)) {
      if (ref.file !== undefined) {
        if (!(ref.file instanceof Blob)) throw new Error('无法读取草稿附件');
        pending.set(ref.id, ref.file);
        delete ref.file;
      }
    }
  }
  return { editors: copy, pending };
}

function object(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
const strings = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string');
function validShopping(list: unknown): list is GroceryList {
  if (
    !object(list) ||
    !strings(list.titles) ||
    !strings(list.missing) ||
    !Array.isArray(list.items)
  )
    return false;
  if (
    list.recipeIds !== undefined &&
    (!Array.isArray(list.recipeIds) ||
      !list.recipeIds.every((id) => id === null || typeof id === 'string'))
  )
    return false;
  if (
    list.ingredientsById !== undefined &&
    (!object(list.ingredientsById) || !strings(Object.values(list.ingredientsById)))
  )
    return false;
  return list.items.every(
    (row) =>
      object(row) &&
      typeof row.name === 'string' &&
      typeof row.amount === 'string' &&
      strings(row.sources) &&
      typeof row.checked === 'boolean' &&
      (row.amounts === undefined || strings(row.amounts)) &&
      (row.unspecifiedCount === undefined || Number.isFinite(row.unspecifiedCount)) &&
      (row.portions === undefined ||
        (Array.isArray(row.portions) &&
          row.portions.every(
            (p) =>
              object(p) &&
              typeof p.id === 'string' &&
              typeof p.title === 'string' &&
              strings(p.amounts) &&
              Number.isFinite(p.unspecifiedCount),
          ))),
  );
}

function validFile(v: unknown) {
  return (
    object(v) &&
    typeof v.id === 'string' &&
    !!v.id &&
    typeof v.name === 'string' &&
    typeof v.type === 'string' &&
    v.file === undefined &&
    (v.seconds === undefined || Number.isFinite(v.seconds))
  );
}
function validForm(form: unknown, key: string) {
  if (!object(form)) return false;
  for (const k of [
    'title',
    'content',
    'detail',
    'date',
    'notes',
    'mood',
    'tags',
    'coverId',
    'category',
    'ingredients',
    'expiryDate',
    'ocrText',
    'entryDate',
    'weather',
    'place',
  ]) {
    if (form[k] !== undefined && typeof form[k] !== 'string') return false;
  }
  for (const k of ['files', 'photos']) {
    const refs = form[k];
    if (refs !== undefined && (!Array.isArray(refs) || !refs.every(validFile))) return false;
  }
  if (form.audio != null && !validFile(form.audio)) return false;
  if (
    form.steps !== undefined &&
    (!Array.isArray(form.steps) ||
      !form.steps.every(
        (s) =>
          object(s) &&
          typeof s.id === 'string' &&
          typeof s.text === 'string' &&
          Array.isArray(s.attachments) &&
          s.attachments.every(validFile),
      ))
  )
    return false;
  if (key.startsWith('note:')) return typeof form.content === 'string';
  if (key.startsWith('cooking:'))
    return typeof form.notes === 'string' && Array.isArray(form.files);
  return typeof form.title === 'string' && Array.isArray(form.files) && Array.isArray(form.steps);
}

function validDraft(d: unknown): d is Draft {
  if (
    !object(d) ||
    typeof d.key !== 'string' ||
    !/^(?:(?:recipes|documents):.+:|note:.+|cooking:.+:.+)$/.test(d.key) ||
    typeof d.revision !== 'string'
  )
    return false;
  try {
    JSON.parse(d.revision);
  } catch {
    return false;
  }
  return validForm(d.value, d.key) && (d.base === undefined || validForm(d.base, d.key));
}

function validPreferences(p: unknown): p is Preferences {
  return (
    object(p) &&
    Object.entries(p).every(([key, value]) => {
      if (key === themeKey) return value === 'light' || value === 'dark' || value === 'auto';
      if (key === photoPlanKey)
        return (
          Array.isArray(value) &&
          value.every((v) => object(v) && typeof v.id === 'string' && typeof v.done === 'boolean')
        );
      return personalKeys.includes(key) && strings(value);
    })
  );
}
export function parsePersonal(value: unknown): PersonalBackup {
  if (
    !object(value) ||
    !Array.isArray(value.drafts) ||
    !value.drafts.every(validDraft) ||
    new Set(value.drafts.map((d) => d.key)).size !== value.drafts.length
  )
    throw new Error('编辑草稿无效或重复');
  if (value.shopping !== null && !validShopping(value.shopping))
    throw new Error('采购清单格式无效');
  if (!validPreferences(value.preferences)) throw new Error('个人偏好或历史记录无效');
  let vault: PersonalBackup['vault'] = null;
  if (value.vault !== null) {
    const item = value.vault;
    if (!object(item) || typeof item.ciphertext !== 'string' || typeof item.checksum !== 'string')
      throw new Error('密码本备份格式无效');
    vault = { ciphertext: item.ciphertext, checksum: item.checksum };
  }
  return {
    drafts: value.drafts,
    shopping: value.shopping,
    ...(value.bookmarks === undefined ? {} : { bookmarks: parseBookmarks(value.bookmarks) }),
    preferences: value.preferences,
    vault,
  };
}

export function readPreferences(): Preferences {
  const result: Preferences = {};
  for (const key of [...personalKeys, themeKey]) {
    const raw = localStorage.getItem(key);
    if (raw !== null) result[key] = key === themeKey ? raw : JSON.parse(raw);
  }
  if (!validPreferences(result)) throw new Error('无法读取个人偏好或历史记录');
  return result;
}

export function mergePreferences(local: Preferences, incoming: Preferences) {
  const next = { ...incoming, ...local };
  for (const key of personalKeys) {
    if (!local[key] || !incoming[key]) continue;
    if (key === photoPlanKey) {
      const items = [...(local[key] as PlanItem[]), ...(incoming[key] as PlanItem[])];
      const seen = new Set<string>();
      next[key] = items.filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
    } else {
      const limit =
        key === recentPhotoKey
          ? 20
          : key === recentDocumentKey
            ? 10
            : Object.values(searchKeys).includes(key)
              ? 6
              : Infinity;
      next[key] = [...new Set([...(local[key] as string[]), ...(incoming[key] as string[])])].slice(
        0,
        limit,
      );
    }
  }
  return next;
}

export function writePreferences(prefs: Preferences) {
  for (const key of [...personalKeys, themeKey]) {
    const item = prefs[key];
    if (item === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, typeof item === 'string' ? item : JSON.stringify(item));
  }
}
