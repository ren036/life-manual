import { localDateKey } from './dueDates';
import type { NoteEntry } from './types';

export function journalMatch(note: NoteEntry, filter: string, today: string) {
  if (filter === 'photos') return !!note.photos?.length;
  const day = localDateKey(new Date(note.createdAt));
  if (!day) return false;
  if (filter === 'anniversary') return day < today && day.slice(5) === today.slice(5);
  return filter === 'month:' + day.slice(0, 7);
}

export function journalMonths(notes: NoteEntry[]) {
  const months = new Map<string, number>();
  for (const note of notes) {
    const key = localDateKey(new Date(note.createdAt)).slice(0, 7);
    if (!key) continue;
    months.set(key, (months.get(key) ?? 0) + 1);
  }
  return [...months].sort(([a], [b]) => b.localeCompare(a));
}

export function journalLabel(filter: string) {
  if (filter === 'photos') return '有照片的随记';
  if (filter === 'anniversary') return '往年今天';
  if (filter.startsWith('month:')) {
    const [year, month] = filter.slice(6).split('-');
    return year + ' 年 ' + Number(month) + ' 月';
  }
}
