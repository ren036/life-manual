import type { Recipe } from './types';

export interface ShoppingListItem {
  name: string;
  amounts: string[];
  unspecifiedCount: number;
  recipes: string[];
}

const numberPart = '(?:\\d+\\s*\\/\\s*\\d+|\\d+(?:\\.\\d+)?|半)';
const units =
  'kg|ml|g|l|千克|公斤|毫升|小勺|大勺|茶匙|汤匙|克|斤|两|升|个|只|颗|枚|根|棵|把|片|块|包|袋|盒|瓶|罐|勺|杯';
const amountPattern = new RegExp(
  '^(.+?)\\s*(' + numberPart + ')(?:\\s*[-–—~〜至到]\\s*(' + numberPart + '))?\\s*(' + units + ')$',
  'i',
);
function round(n: number) {
  return Number(n.toFixed(6));
}
function quantity(v: string) {
  if (v === '半') return 0.5;
  const [a, b = '1'] = v.split('/');
  return Number(a) / Number(b);
}
function splitIngredient(ingredient: string): { name: string; amount?: string } {
  const original = ingredient.trim().replace(/\s+/g, ' ');
  // NFKC would turn a mixed fraction such as 1½ into 11/2.
  if (/\d[¼½¾⅐-⅞]/u.test(original)) return { name: original };
  const normalized = original.normalize('NFKC').replace(/⁄/g, '/');
  const vague = normalized.match(/^(.+?)\s*(适量|少许)$/);
  if (vague) return { name: vague[1].trim(), amount: vague[2] };
  const match = normalized.match(amountPattern);
  if (!match) return { name: original };
  const [, prefix, low, high, rawUnit] = match;
  const name = prefix.trim();
  // Never silently treat the tail of an unsupported quantity as a standalone amount.
  if (/[\d.\/~–—\-至到+×*半]$/.test(name)) return { name: original };
  const a = quantity(low),
    b = high ? quantity(high) : a;
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return { name: original };
  const unit = rawUnit.toLowerCase();
  const factor = ['kg', '千克', '公斤', 'l', '升'].includes(unit) ? 1000 : 1;
  const base = ['ml', 'l', '毫升', '升'].includes(unit)
    ? '毫升'
    : ['kg', 'g', '千克', '公斤', '克'].includes(unit)
      ? '克'
      : unit;
  return { name, amount: String(a * factor) + (high ? '–' + b * factor : '') + base };
}

export function buildShoppingList(recipes: Recipe[]): ShoppingListItem[] {
  const grouped = new Map<string, ShoppingListItem>();

  recipes.forEach((recipe) => {
    recipe.ingredients.forEach((ingredient) => {
      const { name, amount } = splitIngredient(ingredient);
      if (!name) return;
      const key = name.toLocaleLowerCase('zh-CN');
      const item = grouped.get(key) || {
        name,
        amounts: [],
        unspecifiedCount: 0,
        recipes: [],
      };
      if (amount) item.amounts.push(amount);
      else item.unspecifiedCount += 1;
      if (!item.recipes.includes(recipe.title)) item.recipes.push(recipe.title);
      grouped.set(key, item);
    });
  });

  return [...grouped.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
}

export function shoppingAmountLabel(item: ShoppingListItem): string {
  if (!item.amounts.length) return '按需购买';
  const parsed = item.amounts.map((v) =>
    v.match(/^(\d+(?:\.\d+)?)(?:–(\d+(?:\.\d+)?))?\s*([a-zA-Z\u4e00-\u9fff]+)$/),
  );
  let amounts = item.amounts.join(' + ');
  if (parsed.every((m) => m && m[3] === parsed[0]?.[3])) {
    const min = round(parsed.reduce((n, m) => n + Number(m![1]), 0));
    const max = round(parsed.reduce((n, m) => n + Number(m![2] ?? m![1]), 0));
    amounts = (min === max ? String(min) : min + '–' + max) + ' ' + parsed[0]![3];
  }
  return item.unspecifiedCount ? `${amounts}，另有 ${item.unspecifiedCount} 道菜未标用量` : amounts;
}

export interface GroceryList {
  titles: string[];
  // Older lists only stored titles. Keep the two arrays aligned during migration.
  recipeIds?: (string | null)[];
  token?: string;
  ingredientsById?: Record<string, string>;
  missing: string[];
  items: {
    name: string;
    amount: string;
    sources: string[];
    portions?: { id: string; title: string; amounts: string[]; unspecifiedCount: number }[];
    checked: boolean;
    amounts?: string[];
    unspecifiedCount?: number;
  }[];
}
export function createGroceryList(recipes: Recipe[]): GroceryList {
  const portions = new Map<string, NonNullable<GroceryList['items'][number]['portions']>>();
  for (const recipe of recipes)
    for (const row of buildShoppingList([recipe])) {
      const key = row.name.toLowerCase();
      const entries = portions.get(key) ?? [];
      entries.push({
        id: recipe.id,
        title: recipe.title,
        amounts: row.amounts,
        unspecifiedCount: row.unspecifiedCount,
      });
      portions.set(key, entries);
    }
  return {
    ingredientsById: Object.fromEntries(recipes.map((r) => [r.id, JSON.stringify(r.ingredients)])),
    recipeIds: recipes.map((recipe) => recipe.id),
    titles: recipes.map((recipe) => recipe.title),
    missing: recipes
      .filter((recipe) => !recipe.ingredients.some((value) => value.trim()))
      .map((recipe) => recipe.title),
    items: buildShoppingList(recipes).map((item) => ({
      name: item.name,
      amount: shoppingAmountLabel(item),
      amounts: item.amounts,
      unspecifiedCount: item.unspecifiedCount,
      sources: item.recipes,
      portions: portions.get(item.name.toLowerCase()),
      checked: false,
    })),
  };
}
export function inGroceryList(list: GroceryList, recipe: Recipe) {
  return list.titles.some((title, i) =>
    list.recipeIds?.[i] ? list.recipeIds[i] === recipe.id : title === recipe.title,
  );
}

function measurements(row: GroceryList['items'][number]) {
  if (row.amounts) return { amounts: row.amounts, unspecifiedCount: row.unspecifiedCount ?? 0 };
  // v1 stored a rendered amount, including optional unquantified portions.
  const [amount, extra] = row.amount.split('，另有 ');
  const amounts =
    amount === '按需购买'
      ? []
      : amount.split(' + ').map((value) => value.replace(/^(\d+(?:\.\d+)?)\s+/, '$1'));
  return { amounts, unspecifiedCount: extra ? parseInt(extra, 10) : amounts.length ? 0 : 1 };
}

export function appendRecipes(list: GroceryList, recipes: Recipe[]) {
  const seen = new Set<string>();
  const fresh = recipes.filter((recipe) => {
    if (inGroceryList(list, recipe) || seen.has(recipe.id)) return false;
    seen.add(recipe.id);
    return true;
  });
  if (!fresh.length) return { list, added: 0 };
  const addition = createGroceryList(fresh);
  const items = list.items.slice();
  for (const row of addition.items) {
    // A checked row records an actual purchase. Only aggregate outstanding quantities.
    const index = items.findIndex(
      (item) =>
        !item.checked && item.sources.length && item.name.toLowerCase() === row.name.toLowerCase(),
    );
    if (index < 0) {
      items.push(row);
      continue;
    }
    const old = items[index];
    const previous = measurements(old);
    const amounts = [...previous.amounts, ...row.amounts!];
    const unspecifiedCount = previous.unspecifiedCount + row.unspecifiedCount!;
    const sources = [...new Set([...old.sources, ...row.sources])];
    const amount = shoppingAmountLabel({
      name: old.name,
      amounts,
      unspecifiedCount,
      recipes: sources,
    });
    const portions = old.portions && row.portions ? [...old.portions, ...row.portions] : undefined;
    items[index] = { ...old, amounts, unspecifiedCount, sources, amount, portions };
  }
  return {
    added: fresh.length,
    list: {
      ...list,
      items,
      ingredientsById: { ...list.ingredientsById, ...addition.ingredientsById },
      titles: [...list.titles, ...addition.titles],
      recipeIds: [
        ...list.titles.map((_, i) => list.recipeIds?.[i] ?? null),
        ...fresh.map((recipe) => recipe.id),
      ],
      missing: [...list.missing, ...addition.missing],
    },
  };
}

export function clearPurchased(list: GroceryList): GroceryList {
  return keepRows(
    list,
    list.items.filter((row) => !row.checked),
  );
}
export function keepRows(list: GroceryList, items: GroceryList['items']) {
  const remaining = new Set([
    ...items.filter((row) => !row.portions).flatMap((row) => row.sources),
    ...list.missing,
  ]);
  const ids = new Set(items.flatMap((row) => row.portions?.map((p) => p.id) ?? []));
  const kept = (title: string, i: number) =>
    remaining.has(title) || ids.has(list.recipeIds?.[i] ?? '');
  return {
    ...list,
    items,
    titles: list.titles.filter(kept),
    ingredientsById: Object.fromEntries(
      Object.entries(list.ingredientsById ?? {}).filter(([id]) =>
        list.recipeIds?.some((v, i) => v === id && kept(list.titles[i], i)),
      ),
    ),
    recipeIds: list.titles.flatMap((title, i) =>
      kept(title, i) ? [list.recipeIds?.[i] ?? null] : [],
    ),
  };
}

export function shoppingListText(list: GroceryList): string {
  return [
    list.titles.length ? '采购清单（' + list.titles.join('、') + '）' : '采购清单',
    ...list.items.map(
      (item) => (item.checked ? '☑ ' : '☐ ') + item.name + (item.amount ? ' · ' + item.amount : ''),
    ),
    ...(list.missing.length ? ['未填写食材：' + list.missing.join('、')] : []),
  ].join('\n');
}
export function changedIngredients(list: GroceryList, recipe: Recipe) {
  const i = list.titles.findIndex((title, i) =>
    list.recipeIds?.[i] ? list.recipeIds[i] === recipe.id : title === recipe.title,
  );
  if (i < 0) return false;
  const old = list.ingredientsById?.[recipe.id];
  if (old !== undefined)
    return old !== JSON.stringify(recipe.ingredients) || recipe.title !== list.titles[i];
  // Legacy rows lack per-recipe portions. Offer a preview only when ownership is clear.
  const rows = list.items.filter((row) => row.sources.includes(list.titles[i]));
  if (rows.some((row) => row.sources.length !== 1)) return false;
  if (!rows.length)
    return list.missing.includes(list.titles[i]) && recipe.ingredients.some((v) => v.trim());
  const expected = createGroceryList([recipe]).items;
  return (
    rows.length !== expected.length ||
    expected.some((v) => !rows.some((row) => row.name === v.name && row.amount === v.amount))
  );
}
export function refreshIngredients(list: GroceryList, recipe: Recipe) {
  const index = list.titles.findIndex((title, i) =>
    list.recipeIds?.[i] ? list.recipeIds[i] === recipe.id : title === recipe.title,
  );
  if (index < 0) return appendRecipes(list, [recipe]).list;
  const title = list.titles[index];
  const purchased = new Set<string>();
  const items: GroceryList['items'] = [];
  for (const row of list.items) {
    const affected = row.portions?.some((p) => p.id === recipe.id) ?? row.sources.includes(title);
    if (!affected) {
      items.push(row);
      continue;
    }
    if (row.checked) {
      items.push(row);
      purchased.add(row.name.toLowerCase());
      continue;
    }
    if (!row.portions && row.sources.length > 1)
      throw new Error('旧清单含多道菜共用的食材，无法拆分。请手动核对或重新生成清单。');
    const portions = row.portions?.filter((p) => p.id !== recipe.id);
    if (!portions?.length) continue;
    const amounts = portions.flatMap((p) => p.amounts);
    const unspecifiedCount = portions.reduce((n, p) => n + p.unspecifiedCount, 0);
    const sources = [...new Set(portions.map((p) => p.title))];
    items.push({
      ...row,
      portions,
      amounts,
      unspecifiedCount,
      sources,
      amount: shoppingAmountLabel({ name: row.name, amounts, unspecifiedCount, recipes: sources }),
    });
  }
  const base = {
    ...list,
    items,
    titles: list.titles.filter((_, i) => i !== index),
    recipeIds: list.recipeIds?.filter((_, i) => i !== index),
    missing: list.missing.filter((v) => v !== title),
  };
  const remaining = recipe.ingredients.filter(
    (v) => !purchased.has(splitIngredient(v).name.toLowerCase()),
  );
  const next = appendRecipes(base, [{ ...recipe, ingredients: remaining }]).list;
  if (recipe.ingredients.some((v) => v.trim()))
    next.missing = next.missing.filter((v) => v !== recipe.title);
  next.ingredientsById = {
    ...next.ingredientsById,
    [recipe.id]: JSON.stringify(recipe.ingredients),
  };
  return next;
}
