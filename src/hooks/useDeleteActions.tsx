import { useEffect, useRef } from 'react';
import type { TrashEntry } from '../types';
import { showUndo } from '../undo';
import { notifications } from '@mantine/notifications';
import {
  moveToTrash,
  getAttachmentFiles,
  restoreTrashEntry,
  modifyRecipe,
} from '../storage/database';
import { checkCurrent, EditConflict } from '../storage/revisions';
import { errorToast } from '../toast';
import type { AppTab, CookingRecord, DocumentItem, NoteEntry, Recipe } from '../types';
import type { AppStore } from './useAppData';

function undoId(entry: TrashEntry) {
  return 'trash-' + entry.kind + '-' + entry.item.id + '-' + entry.item.deletedAt;
}
export function useDeleteActions(
  { refresh, saved, trashItems }: AppStore,
  setTab: (tab: AppTab) => void,
) {
  const previous = useRef<string[]>([]);
  useEffect(() => {
    const current = trashItems.map(undoId);
    const keys = new Set(current);
    for (const id of previous.current) if (!keys.has(id)) notifications.hide(id);
    previous.current = current;
  }, [trashItems]);
  async function removeCookingRecord(recipe: Recipe, record: CookingRecord) {
    try {
      notifications.hide('quick-cooking-' + record.id);
      const files = await getAttachmentFiles(record.attachments);
      saved(
        await modifyRecipe(recipe.id, (current) => {
          checkCurrent(
            current.cookingRecords?.find((entry) => entry.id === record.id),
            record,
          );
          return {
            ...current,
            cookingRecords: (current.cookingRecords ?? []).filter(
              (entry) => entry.id !== record.id,
            ),
          };
        }),
      );
      showUndo('已删除本次下厨记录', '下厨记录已恢复', async () => {
        saved(
          await modifyRecipe(
            recipe.id,
            (current) => {
              const entries = current.cookingRecords ?? [];
              return entries.some((entry) => entry.id === record.id)
                ? current
                : { ...current, cookingRecords: [...entries, record] };
            },
            files,
          ),
        );
      });
    } catch {
      errorToast('删除下厨记录失败，请重试');
    }
  }

  async function removeRecord(item: Recipe | DocumentItem | NoteEntry) {
    try {
      const entry = await moveToTrash(item);
      await refresh();
      setTab(entry.kind === 'note' ? 'notes' : entry.kind === 'recipe' ? 'recipes' : 'documents');
      showUndo(
        `「${item.title}」已移至回收站`,
        '已恢复记录和附件',
        async () => {
          await restoreTrashEntry(entry);
          await refresh();
        },
        undoId(entry),
      );
    } catch (error) {
      if (error instanceof EditConflict) {
        errorToast('记录已更新，请核对后再删除');
        await refresh();
      } else errorToast('删除失败，请重试');
    }
  }
  return { removeRecord, removeCookingRecord };
}
