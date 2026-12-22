import { daysFromDate } from './dueDates';
import type { Recipe } from './types';

const dishes = [
  {
    title: '番茄炒蛋',
    picture: 'eggs',
    category: '家常菜',
    time: 15,
    ingredients: ['番茄 2个', '鸡蛋 3个', '小葱 1根', '油 2勺', '盐 少许'],
    steps: [
      '番茄切块，小葱切碎。鸡蛋加少许盐打散。',
      '起锅热油，倒入蛋液，轻推成大块，刚凝固就盛出。',
      '再加少许油，把番茄炒出汁，倒回鸡蛋翻匀，调味后撒葱花。',
    ],
  },
  {
    title: '红烧鸡翅',
    picture: 'wings',
    category: '下饭菜',
    time: 35,
    ingredients: ['鸡中翅 8个', '姜 3片', '生抽 2勺', '老抽 1小勺', '冰糖 10克', '白芝麻 少许'],
    steps: [
      '鸡翅擦干，两面划浅刀。姜切片备用。',
      '鸡翅两面煎至金黄，放姜片炒香，加入生抽、老抽、冰糖，添热水没过鸡翅。',
      '加盖小火焖至完全熟透，开盖收浓汤汁，撒白芝麻。',
    ],
  },
  {
    title: '蒜蓉小青菜',
    picture: 'greens',
    category: '素菜',
    time: 10,
    ingredients: ['小青菜 300克', '大蒜 3瓣', '油 1勺', '盐 少许'],
    steps: [
      '青菜洗净，较大的沿根部对半切开，沥干水分。',
      '蒜切末，锅里加油，小火炒香一半蒜末。',
      '转大火，先炒菜梗再炒菜叶。加入剩余蒜末和盐，快速翻匀出锅。',
    ],
  },
  {
    title: '葱油拌面',
    picture: 'noodles',
    category: '主食',
    time: 20,
    ingredients: ['细面 100克', '小葱 4根', '鸡蛋 1个', '生抽 1勺', '白糖 半小勺', '油 2勺'],
    steps: [
      '小葱切段，葱白、葱绿分开。生抽和糖调成拌面汁。',
      '煎好鸡蛋盛出。冷油放入葱白，小火熬香后加入葱绿，熬至焦黄关火。',
      '面条煮熟沥干，趁热拌入酱汁和葱油，放上煎蛋和葱段。',
    ],
  },
];

export type SampleDish = (typeof dishes)[number];
type Recommendation = { recipe: Recipe; reason: '还没尝试' | '好久没吃' | '今日推荐' };
type Idea = Recommendation | { sample: SampleDish };

export const batchSize = 4;

function rotate<T>(items: T[], start: number) {
  if (!items.length) return [];
  const index = start % items.length;
  return items.slice(index).concat(items.slice(0, index));
}

// Use a local calendar day as the rotation index. Reloading or reordering the
// library must not reshuffle the current day's recommendations.
export function dailyIdeas(recipes: Recipe[], today: string): Idea[] {
  const day = Math.floor(Date.parse(today) / 86400000);
  const favorites: Recommendation[] = [];
  const untried: Recommendation[] = [];
  const revisit: Recommendation[] = [];
  const recent: Recommendation[] = [];
  for (const recipe of recipes) {
    if (recipe.deletedAt != null) continue;
    if (!recipe.cookingRecords?.length) {
      const group = recipe.favorite ? favorites : untried;
      group.push({ recipe, reason: '还没尝试' });
      continue;
    }
    // Cooking records may be backfilled or imported out of order.
    let latest: number | undefined;
    for (const entry of recipe.cookingRecords) {
      const days = daysFromDate(entry.date, today);
      if (days !== undefined && days <= 0 && (latest === undefined || days > latest)) latest = days;
    }
    if (latest !== undefined && latest <= -7) revisit.push({ recipe, reason: '好久没吃' });
    else recent.push({ recipe, reason: '今日推荐' });
  }

  // Interleave reasons. Advance each group by the number of places it took
  // on the first page, so a large library gets a fresh batch tomorrow.
  const groups = [favorites, revisit, untried];
  const slots: Recommendation[][] = [];
  for (let i = 0; i < batchSize && slots.length < batchSize; i++) {
    for (const group of groups) {
      if (group[i] && slots.length < batchSize) slots.push(group);
    }
  }
  function forToday(group: Recommendation[], count: number) {
    group.sort((a, b) => a.recipe.id.localeCompare(b.recipe.id));
    return rotate(group, day * (count && count < group.length ? count : 1));
  }
  const rotated = groups.map((group) =>
    forToday(group, slots.filter((slot) => slot === group).length),
  );
  const ordered: Recommendation[] = [];
  const rounds = Math.max(...rotated.map((group) => group.length));
  for (let i = 0; i < rounds; i++) {
    for (const group of rotated) if (group[i]) ordered.push(group[i]);
  }
  for (const item of forToday(recent, batchSize - slots.length)) ordered.push(item);
  if (ordered.length >= batchSize) return ordered;

  const titles = new Set(ordered.map((item) => item.recipe.title.trim()));
  const samples = dishes.filter((d) => !titles.has(d.title));
  const fill = ordered.length ? rotate(samples, day) : samples;
  return [...ordered, ...fill.slice(0, batchSize - ordered.length).map((sample) => ({ sample }))];
}

// Wrap only after all personal recipes have been shown. With 5–7 recipes,
// reuse only as many as needed to keep the four-card layout.
export function ideaBatch(ideas: Idea[], offset: number) {
  if (ideas.length <= batchSize) return ideas;
  return Array.from({ length: batchSize }, (_, i) => ideas[(offset + i) % ideas.length]);
}
