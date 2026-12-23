import type { Recipe } from '../types';

// Compare persisted JSON values independently of key order and absent optional fields.
export function signature(value: unknown): string {
  return JSON.stringify(value, (_, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(
          Object.keys(item)
            .sort()
            .map((key) => [key, item[key]]),
        )
      : item,
  );
}

export class EditConflict extends Error {
  constructor(message = '记录已在其他窗口更改或删除。请保留草稿并关闭，再打开最新记录核对。') {
    super(message);
  }
}
export function checkCurrent(current: unknown, expected: unknown) {
  if (signature(current) !== signature(expected)) throw new EditConflict();
}

function recipeBody({ favorite, cookingRecords, ...body }: Recipe) {
  return body;
}

export function mergeRecipeEdit(current: Recipe, original: Recipe, edited: Recipe): Recipe {
  checkCurrent(recipeBody(current), recipeBody(original));
  return {
    ...edited,
    cookingRecords: current.cookingRecords,
    favorite: !!edited.favorite === !!original.favorite ? current.favorite : edited.favorite,
  };
}

export interface StoredDraft<T> {
  revision: string;
  value: T;
  token?: string;
  base?: T;
}

export function restoreDraft<T extends object>(
  draft: StoredDraft<T>,
  revision: string,
  initial: T,
) {
  const previous = JSON.parse(draft.revision);
  const current = JSON.parse(revision);
  const oldItem = previous?.initialItem;
  const newItem = current?.initialItem;
  const recipe = oldItem?.ingredients && newItem?.ingredients;
  const conflict = recipe
    ? signature(recipeBody(oldItem)) !== signature(recipeBody(newItem))
    : signature(previous) !== signature(current);
  const value = { ...draft.value };
  // Carry over only edited fields. Earlier drafts did not store an initial form.
  if (draft.base) {
    for (const key of Object.keys(initial) as (keyof T)[]) {
      // Keep the day selected when starting a new journal entry.
      if (key === 'entryDate' && previous === null && current === null && key in draft.value)
        continue;
      // A new document's folder and privacy defaults belong to the draft, even
      // when resumed via a different shortcut.
      if (
        !oldItem &&
        !newItem &&
        'masked' in initial &&
        (key === 'category' || key === 'masked') &&
        key in draft.value
      )
        continue;
      if (signature(draft.base[key]) === signature(value[key])) value[key] = initial[key];
    }
  } else if (recipe && 'favorite' in value && value.favorite === !!oldItem.favorite) {
    value.favorite = !!newItem.favorite;
  }
  return { conflict, value };
}
