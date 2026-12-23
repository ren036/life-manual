import type { AddMode, Recipe, DocumentItem } from './types';

const CATEGORY_PRESETS: Record<AddMode, string[]> = {
  recipes: ['家常菜', '早餐', '主食', '汤羹', '烘焙', '甜点', '饮品'],
  documents: [
    '证件资料',
    '医疗健康',
    '发票票据',
    '保修说明',
    '合同文件',
    '家庭与房屋',
    '车辆',
    '教育',
    '拍照参考',
    '其他',
  ],
};

export function categoryOptions(mode: AddMode, current?: string): string[] {
  return [...new Set([...(current ? [current] : []), ...CATEGORY_PRESETS[mode]])];
}

export function parseTags(value: string): string[] {
  return [
    ...new Set(
      value
        .split(/[，,、\s]+/)
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  ];
}

export const tagLimit = 12;
export function planOrganization(
  items: (Recipe | DocumentItem)[],
  category: string | undefined,
  tags: string[],
) {
  return items.flatMap((original) => {
    const existing = original.tags ?? [];
    const merged = [...new Set([...existing, ...tags])];
    const next = category || original.category;
    if (
      merged.length > tagLimit ||
      (merged.length === existing.length && next === original.category)
    )
      return [];
    return [{ original, updated: { ...original, category: next, tags: merged } }];
  });
}
