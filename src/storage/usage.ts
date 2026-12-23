import { allAttachments } from '../attachments';
import type { AppData } from '../types';

export const storageCategories = {
  recipes: '菜谱',
  documents: '资料',
  notes: '随记',
  trash: '回收站',
  unused: '未关联附件',
};
type Category = keyof typeof storageCategories;
type Owner = { group: Category; title: string; name: string };
export function summarizeUsage(data: AppData, sizes: Map<string, number>) {
  const owners = new Map<string, Owner>();
  for (const group of ['recipes', 'documents', 'notes'] as const) {
    for (const item of data[group]) {
      for (const { id, name } of allAttachments(item)) {
        if (!owners.has(id) || owners.get(id)?.group === 'trash')
          owners.set(id, {
            group: item.deletedAt === undefined ? group : 'trash',
            title: item.title,
            name: 'masked' in item && item.masked ? '已遮挡的附件' : name,
          });
      }
    }
  }
  const categories = (Object.keys(storageCategories) as Category[]).map((group) => ({
    group,
    label: storageCategories[group],
    bytes: 0,
    count: 0,
  }));
  let bytes = 0,
    encodedBytes = 0;
  const largest: Array<Owner & { size: number; id: string }> = [];
  for (const [id, size] of sizes) {
    const { group, title, name } = owners.get(id) ?? { group: 'unused', title: '', name: '' };
    const row = categories.find((r) => r.group === group)!;
    row.bytes += size;
    row.count++;
    bytes += size;
    if (group !== 'unused') {
      encodedBytes += Math.ceil(size / 3) * 4;
      largest.push({ group, title, name, size, id });
    }
  }
  const missing = [...owners.keys()].filter((id) => !sizes.has(id)).length;
  return {
    bytes,
    count: sizes.size,
    categories,
    missing,
    estimate: encodedBytes + new Blob([JSON.stringify(data)]).size,
    largest: largest.sort((a, b) => b.size - a.size).slice(0, 5),
  };
}
export function formatBytes(value = 0) {
  if (value < 1024) return value + ' B';
  const unit = value >= 1024 ** 3 ? 3 : value >= 1024 ** 2 ? 2 : 1;
  return (value / 1024 ** unit).toFixed(1) + ' ' + ['B', 'KB', 'MB', 'GB'][unit];
}
