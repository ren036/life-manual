import { localDateKey, daysFromDate, validTimestamp } from './dueDates';
import type { Mood, NoteEntry } from './types';

export const moodIcons: Record<Mood, string> = {
  开心: '😄',
  平静: '😌',
  低落: '😔',
  焦虑: '😟',
  生气: '😤',
};
export const moods = Object.keys(moodIcons) as Mood[];
export const weatherOptions = ['晴', '多云', '阴', '雨', '雪', '雾', '大风'];
export type NoteStart = { date?: string; photos?: File[]; voice?: boolean };
export function noteDay(note: NoteEntry) {
  return note.entryDate || localDateKey(new Date(note.createdAt));
}
export function noteTime(note: NoteEntry) {
  if (!validTimestamp(note.createdAt)) return '';
  if (note.entryDate && note.entryDate !== localDateKey(new Date(note.createdAt))) return '补记';
  return new Date(note.createdAt).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
export function dayLabel(day: string, today: string) {
  const offset = daysFromDate(day, today);
  if (offset === undefined) return '日期未知';
  const date = new Date(day + 'T12:00:00');
  const label = date.toLocaleDateString('zh-CN', {
    year: day.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
    month: 'long',
    day: 'numeric',
  });
  return (offset === 0 ? '今天 · ' : offset === -1 ? '昨天 · ' : '') + label;
}
export function compareNotes(a: NoteEntry, b: NoteEntry) {
  return noteDay(b).localeCompare(noteDay(a)) || b.createdAt - a.createdAt;
}
export function monthStats(notes: NoteEntry[], month: string) {
  const days = new Map<string, NoteEntry[]>();
  const counts = new Map<Mood, number>();
  let entries = 0,
    photos = 0,
    audio = 0;
  for (const note of notes) {
    const day = noteDay(note);
    if (!day.startsWith(month + '-')) continue;
    const list = days.get(day) ?? [];
    list.push(note);
    days.set(day, list);
    counts.set(note.mood, (counts.get(note.mood) ?? 0) + 1);
    entries++;
    photos += note.photos?.length ?? 0;
    if (note.audio) audio++;
  }
  for (const list of days.values()) list.sort(compareNotes);
  return { days, counts, entries, photos, audio };
}
export function calendarDays(month: string) {
  const first = new Date(month + '-01T12:00:00');
  if (!Number.isFinite(first.getTime())) return [];
  const days = Array<string>((first.getDay() + 6) % 7).fill('');
  for (const d = new Date(first); d.getMonth() === first.getMonth(); d.setDate(d.getDate() + 1)) {
    days.push(localDateKey(d));
  }
  return days;
}
export function shiftMonth(month: string, offset: number) {
  const date = new Date(month + '-01T12:00:00');
  date.setMonth(date.getMonth() + offset);
  return localDateKey(date).slice(0, 7);
}

export function journalMatch(note: NoteEntry, filter: string, today: string) {
  if (filter === 'photos') return !!note.photos?.length;
  if (filter === 'voice') return !!note.audio;
  if (filter === 'starred') return !!note.favorite;
  const day = noteDay(note);
  if (!day) return false;
  if (filter.startsWith('day:')) return filter === 'day:' + day;
  if (filter === 'anniversary') return day < today && day.slice(5) === today.slice(5);
  return filter === 'month:' + day.slice(0, 7);
}

export function journalMonths(notes: NoteEntry[]) {
  const months = new Map<string, number>();
  for (const note of notes) {
    const key = noteDay(note).slice(0, 7);
    if (!key) continue;
    months.set(key, (months.get(key) ?? 0) + 1);
  }
  return [...months].sort(([a], [b]) => b.localeCompare(a));
}

export function journalLabel(filter: string) {
  if (filter === 'photos') return '有照片的随记';
  if (filter === 'voice') return '有录音的随记';
  if (filter === 'starred') return '收藏的随记';
  if (filter.startsWith('day:')) return filter.slice(4);
  if (filter === 'anniversary') return '往年今天';
  if (filter.startsWith('month:')) {
    const [year, month] = filter.slice(6).split('-');
    return year + ' 年 ' + Number(month) + ' 月';
  }
}
