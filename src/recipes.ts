import { daysFromDate, localDateKey } from './dueDates';
import type { Recipe, CookingRecord } from './types';

export function compareCookingDates(a: CookingRecord, b: CookingRecord) {
  return b.date.localeCompare(a.date) || b.createdAt - a.createdAt;
}

export function unfinishedCooking(records: CookingRecord[], today = localDateKey()) {
  const latest = records.filter((r) => r.date === today).sort(compareCookingDates)[0];
  return latest && !latest.notes.trim() && !latest.attachments.length ? latest : undefined;
}

export interface PickOptions {
  favorites: boolean;
  preferNew: boolean;
  skipRecent: boolean;
}

export function pickRecipe(
  recipes: Recipe[],
  options: PickOptions,
  previousId?: string,
  today = localDateKey(),
): Recipe | undefined {
  let pool = recipes.filter((recipe) => {
    if (options.favorites && !recipe.favorite) return false;
    return (
      !options.skipRecent ||
      !recipe.cookingRecords?.some((entry) => {
        const age = daysFromDate(entry.date, today);
        return age !== undefined && age <= 0 && age > -7;
      })
    );
  });
  if (pool.length > 1) pool = pool.filter((recipe) => recipe.id !== previousId);
  if (options.preferNew) {
    const newRecipes = pool.filter((r) => !r.cookingRecords?.length);
    if (newRecipes.length) pool = newRecipes;
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export function screenshotTitle(filename: string, now = new Date()) {
  const stem = filename.replace(/\.[^.]+$/, '').trim();
  return stem &&
    !/^(img[_-]|dsc|image|photo|capture|screenshot|截[图屏]|微信图片|\d{8})/i.test(stem)
    ? stem
    : '截图菜谱 · ' +
        new Intl.DateTimeFormat('zh-CN', {
          month: 'long',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).format(now);
}
