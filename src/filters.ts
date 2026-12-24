import { folderFor, folders, inCabinet } from './documentCabinet';
import { journalLabel, journalMatch } from './journal';
import { expiryGroup, dueSoon } from './dueDates';
import type { LibraryRecord } from './library';

function dimension(value: string) {
  if (['week', 'expired', 'expiring'].includes(value)) return 'expiry';
  if (value === 'special:cooked' || value === 'special:uncooked') return 'cooking';
  if (value === 'anniversary' || value.startsWith('month:') || value.startsWith('day:'))
    return 'period';
  if (value.startsWith('cabinet:')) return 'category';
  if (value.startsWith('tag:')) return value;
  return value.split(':')[0];
}
export function toggleFilter(active: string[], value: string) {
  if (value === 'all') return [];
  if (active.includes(value)) return active.filter((v) => v !== value);
  return [...active.filter((v) => dimension(v) !== dimension(value)), value];
}

export type Kind = 'all' | LibraryRecord['kind'];
export const searchScopes = ['all', 'recipe', 'document', 'note'] as const;
export type Sort = 'recent' | 'name';
type Option = { value: string; label: string };

export function filterOptions(kind: Kind, records: LibraryRecord[]): Option[] {
  if (kind === 'all') return [{ value: 'all', label: '全部类型' }];
  const options = new Map([['all', '全部记录']]);
  if (kind === 'recipe') {
    options.set('special:favorite', '收藏');
    options.set('special:cooked', '做过');
    options.set('special:uncooked', '没做过');
  }
  if (kind === 'document') {
    options.set('recent-docs', '最近查看');
    options.set('pinned', '已置顶');
    options.set('saved', '重要资料');
    options.set('week', '7 天内到期');
    options.set('expiring', '30 天内到期');
    options.set('expired', '已过期');
  }
  if (kind === 'note') {
    options.set('starred', '收藏');
    options.set('photos', '有照片的随记');
    options.set('voice', '有录音的随记');
  }
  const categories = new Map<string, string>();
  const tags = new Map<string, string>();
  for (const record of records) {
    if (record.kind === 'note') {
      categories.set('mood:' + record.item.mood, '心情 · ' + record.item.mood);
    } else {
      categories.set('category:' + record.item.category, record.item.category);
      if (record.kind === 'document' && record.item.masked) continue;
    }
    for (const tag of record.item.tags || []) tags.set('tag:' + tag, '#' + tag);
  }
  return [...options, ...categories, ...tags].map(([value, label]) => ({ value, label }));
}

function matchesFilter(record: LibraryRecord, filter: string, today: string) {
  if (journalLabel(filter))
    return record.kind === 'note' && journalMatch(record.item, filter, today);
  switch (filter) {
    case 'all':
      return true;
    case 'pinned':
      return record.kind === 'document' && !!record.item.pinned;
    case 'saved':
      return record.kind === 'document'
        ? record.item.important
        : record.kind === 'recipe' && record.item.favorite;
    case 'week':
      return record.kind === 'document' && dueSoon(record.item.expiryDate, today);
    case 'expiring':
    case 'expired':
      return record.kind === 'document' && expiryGroup(record.item.expiryDate, today) === filter;
    case 'special:favorite':
      return record.kind === 'recipe' && record.item.favorite;
    case 'special:cooked':
      return record.kind === 'recipe' && !!record.item.cookingRecords?.length;
    case 'special:uncooked':
      return record.kind === 'recipe' && !record.item.cookingRecords?.length;
    default:
      if (filter.startsWith('mood:'))
        return record.kind === 'note' && record.item.mood === filter.slice(5);
      if (filter.startsWith('cabinet:'))
        return record.kind === 'document' && folderFor(record.item) === filter.slice(8);
      if (record.kind === 'document' && record.item.masked && filter.startsWith('tag:'))
        return false;
      if (filter.startsWith('category:'))
        return record.kind !== 'note' && record.item.category === filter.slice(9);
      return filter.startsWith('tag:') && record.item.tags?.includes(filter.slice(4));
  }
}

export function filterLabel(v: string, options: Option[]) {
  return (
    folders.find(([name]) => v === 'cabinet:' + name)?.[1] ??
    journalLabel(v) ??
    options.find((o) => o.value === v)?.label ??
    v.split(':').slice(1).join(':')
  );
}

export function matchesSelection(
  record: LibraryRecord,
  kind: Kind,
  active: string[],
  query: string,
  today: string,
  recent: string[],
) {
  if (kind === 'document' && record.kind === 'document' && !inCabinet(record.item, active, query))
    return false;
  return active.every((v) =>
    v === 'recent-docs' ? recent.includes(record.item.id) : matchesFilter(record, v, today),
  );
}
