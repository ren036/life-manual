import type { NoteStart } from '../journal';
import { mergeRecipeEdit, checkCurrent, EditConflict } from '../storage/revisions';
import { showUndo } from '../undo';
import { localDateKey } from '../dueDates';
import { notifications } from '@mantine/notifications';
import { useState } from 'react';
import {
  insertDocument,
  saveNoteFiles,
  insertRecipe,
  updateRecord,
  modifyRecipe,
} from '../storage/database';
import { toast, errorToast } from '../toast';
import type {
  AddMode,
  CookingRecord,
  DocumentItem,
  NoteEntry,
  PendingAttachment,
  Recipe,
} from '../types';
import type { AppStore } from './useAppData';

type SavedItem = Recipe | DocumentItem;
export type Editor =
  | {
      kind: 'record';
      mode: AddMode;
      item?: SavedItem;
      initialCategory?: string;
    }
  | { kind: 'note'; item?: NoteEntry; start?: NoteStart }
  | { kind: 'cooking'; recipe: Recipe; record?: CookingRecord };

export function useEditor(
  { saved, refresh, epoch }: AppStore,
  openRecord: (kind: 'recipes' | 'documents', id: string) => void,
  onNoteCreated: (note: NoteEntry) => void,
) {
  const [editor, setCurrent] = useState<(Editor & { epoch: string | null }) | null>(null);
  const setEditor = (next: Editor | null) => setCurrent(next && { ...next, epoch });
  const closeEditor = () => setEditor(null);
  const startAdd = (mode: AddMode, initialCategory?: string) =>
    setEditor({ kind: 'record', mode, initialCategory });
  const startNote = (item?: NoteEntry, start?: NoteStart) =>
    setEditor({ kind: 'note', item, start });
  const startCooking = (recipe: Recipe, record?: CookingRecord) => {
    if (record) notifications.hide('quick-cooking-' + record.id);
    setEditor({ kind: 'cooking', recipe, record });
  };
  function startEdit(item: SavedItem) {
    const mode = 'ingredients' in item ? 'recipes' : 'documents';
    setEditor({ kind: 'record', mode, item });
  }

  async function saveItem(item: SavedItem, files: PendingAttachment[]) {
    if (editor?.kind !== 'record') return;
    if (editor.item && 'ingredients' in editor.item && 'ingredients' in item) {
      const original = editor.item;
      const changes = item;
      item = await modifyRecipe(
        item.id,
        (current) => mergeRecipeEdit(current, original, changes),
        files,
        editor.epoch,
      );
    } else if (editor.item) await updateRecord(item, editor.item, files, editor.epoch);
    else if ('ingredients' in item) await insertRecipe(item, files, editor.epoch);
    else await insertDocument(item, files, editor.epoch);
    saved(item);
    openRecord(editor.mode, item.id);
    toast(editor.item ? '修改已保存' : '已经保存好了');
    closeEditor();
  }

  async function saveNote(note: NoteEntry, files: PendingAttachment[]) {
    if (editor?.kind !== 'note') return;
    await saveNoteFiles(note, files, editor.item, editor.epoch);
    saved(note);
    closeEditor();
    if (editor.item) toast('随记已更新');
    else onNoteCreated(note);
  }

  async function toggleNoteFavorite(note: NoteEntry) {
    try {
      const next = { ...note, favorite: !note.favorite };
      await saveNoteFiles(next, [], note, epoch);
      saved(next);
      toast(next.favorite ? '已收藏随记' : '已取消收藏');
    } catch {
      await refresh();
      errorToast('随记收藏未更新，请核对最新内容后重试');
    }
  }

  async function toggleFavorite(item: Recipe) {
    try {
      const updated = await modifyRecipe(item.id, (current) => ({
        ...current,
        favorite: !current.favorite,
      }));
      saved(updated);
      toast(updated.favorite ? '已收藏' : '已取消收藏');
    } catch {
      errorToast('收藏更新失败，请重试');
    }
  }

  async function cookedToday(recipe: Recipe) {
    const record: CookingRecord = {
      id: crypto.randomUUID(),
      date: localDateKey(),
      createdAt: Date.now(),
      notes: '',
      attachments: [],
    };
    try {
      saved(
        await modifyRecipe(recipe.id, (current) => ({
          ...current,
          cookingRecords: [...(current.cookingRecords ?? []), record],
        })),
      );
      showUndo(
        '已记录今天做了「' + recipe.title + '」',
        '已撤销下厨记录',
        async () => {
          saved(
            await modifyRecipe(recipe.id, (current) => {
              const entries = current.cookingRecords ?? [];
              checkCurrent(
                entries.find((entry) => entry.id === record.id),
                record,
              );
              return {
                ...current,
                cookingRecords: entries.filter((entry) => entry.id !== record.id),
              };
            }),
          );
        },
        'quick-cooking-' + record.id,
      );
    } catch {
      errorToast('记录失败，请重试');
    }
  }

  async function addCookingRecord(record: CookingRecord, files: PendingAttachment[]) {
    if (editor?.kind !== 'cooking') return;
    const { recipe, record: previous } = editor;
    const updated = await modifyRecipe(
      recipe.id,
      (current) => {
        const entries = current.cookingRecords ?? [];
        if (previous)
          checkCurrent(
            entries.find((entry) => entry.id === previous.id),
            previous,
          );
        return {
          ...current,
          cookingRecords: previous
            ? entries.map((entry) => (entry.id === previous.id ? record : entry))
            : [...entries, record],
        };
      },
      files,
      editor.epoch,
    );
    saved(updated);
    closeEditor();
    toast(previous ? '下厨记录已更新' : '这次下厨已经记录好了');
  }

  async function guardedSave<T>(
    save: (item: T, files: PendingAttachment[]) => Promise<void>,
    item: T,
    files: PendingAttachment[],
  ) {
    try {
      await save(item, files);
    } catch (error) {
      if (error instanceof EditConflict) await refresh();
      throw error;
    }
  }

  return {
    editor,
    closeEditor,
    startAdd,
    startEdit,
    startNote,
    startCooking,
    saveItem: (item: SavedItem, files: PendingAttachment[]) => guardedSave(saveItem, item, files),
    saveNote: (item: NoteEntry, files: PendingAttachment[]) => guardedSave(saveNote, item, files),
    addCookingRecord: (item: CookingRecord, files: PendingAttachment[]) =>
      guardedSave(addCookingRecord, item, files),
    cookedToday,
    toggleFavorite,
    toggleNoteFavorite,
  };
}
