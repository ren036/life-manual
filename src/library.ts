import { noteDay } from './journal';
import { warrantyEntries } from './documentCabinet';
import { joinChineseWords } from './recognizedText';
import { recordAttachments, recipeCover } from './attachments';
import type { AppData, Attachment, DocumentItem, NoteEntry, Recipe } from './types';
export type RecordKind = 'document' | 'note' | 'recipe';
export type LibraryRecord =
  | { kind: 'document'; item: DocumentItem }
  | { kind: 'note'; item: NoteEntry }
  | { kind: 'recipe'; item: Recipe };
export const kindLabels: Record<RecordKind, string> = {
  document: '资料',
  note: '随记',
  recipe: '菜谱',
};
export function libraryRecords(
  data: Pick<AppData, 'documents' | 'notes' | 'recipes'>,
): LibraryRecord[] {
  return [
    ...data.documents.map((item) => ({ kind: 'document' as const, item })),
    ...data.notes.map((item) => ({ kind: 'note' as const, item })),
    ...data.recipes.map((item) => ({ kind: 'recipe' as const, item })),
  ];
}
export function libraryKey(record: LibraryRecord) {
  return record.kind + ':' + record.item.id;
}
export type SearchHit = { target: string; label: string; text: string };
export type SearchFocus = { terms: string[]; target: string };

export function searchFields(record: LibraryRecord) {
  const fields: SearchHit[] = [];
  function add(target: string, label: string, text?: string) {
    if (text) fields.push({ target, label, text });
  }
  function files(items: Attachment[] | undefined, label = '附件') {
    for (const file of items ?? []) add('file:' + file.id, label, file.name);
  }
  add('title', '标题', record.item.title);
  if (record.kind === 'document' && record.item.masked) {
    add('category', '分类', record.item.category);
    return fields;
  }
  if (record.kind === 'note') {
    const { content, mood, audio, photos } = record.item;
    add('body', '随记', content);
    add('mood', '心情', mood);
    add('place', '地点', record.item.place);
    add('weather', '天气', record.item.weather);
    add('date', '日期', noteDay(record.item));
    for (const tag of record.item.tags ?? []) add('tag', '标签', '#' + tag);
    if (audio) files([audio], '录音');
    files(photos, '照片');
    return fields;
  }
  const item = record.item;
  add('category', '分类', item.category);
  for (const tag of item.tags ?? []) add('tag', '标签', tag);
  files(recordAttachments(item));
  if (
    item.attachmentName &&
    !recordAttachments(item).some((file) => file.name === item.attachmentName)
  )
    add('legacy', '附件', item.attachmentName);
  item.steps?.forEach((step, i) => {
    const label = '步骤 ' + (i + 1);
    add('step:' + step.id, label, step.text);
    files(step.attachments, label + ' 附件');
  });
  if ('ingredients' in item) {
    add('body', '心得与备注', item.notes);
    for (const ingredient of item.ingredients) add('ingredient', '食材', ingredient);
    for (const entry of item.cookingRecords ?? []) {
      add('cook:' + entry.id, '下厨心得', entry.notes);
      files(entry.attachments, '下厨照片');
    }
  } else {
    for (const { key, label, text } of warrantyEntries(item.warranty))
      add('warranty:' + key, label, text);
    add('body', '说明', item.description);
    add('ocr', '识别文字', joinChineseWords(item.ocrText ?? ''));
  }
  return fields;
}

export function recordText(record: LibraryRecord) {
  return searchFields(record)
    .map((field) => field.text)
    .join(' ');
}

// Prefer the field covering the most terms, then a term that occurs in fewer fields.
// This keeps a distinctive phrase in a cooking note visible alongside common ingredients.
export function searchHits(record: LibraryRecord, terms: string[]): SearchHit[] {
  if (!terms.length) return [];
  const fields = searchFields(record).map((field) => ({
    ...field,
    lower: field.text.toLowerCase(),
  }));
  const words = [...new Set(terms)]
    .map((term) => ({
      term,
      frequency: fields.filter((field) => field.lower.includes(term)).length,
    }))
    .filter((word) => word.frequency > 0)
    .sort((a, b) => a.frequency - b.frequency);
  const results: SearchHit[] = [];
  let remaining = words;
  while (remaining.length && results.length < 2) {
    let best: SearchHit | undefined;
    let score = 0;
    for (const { target, label, text, lower } of fields) {
      const hits = remaining.filter((word) => lower.includes(word.term));
      if (!hits.length) continue;
      const { term, frequency } = hits[0];
      const weight = hits.length + 1 / frequency + (target === 'title' ? 0 : 0.001);
      if (weight <= score) continue;
      score = weight;
      const first = lower.indexOf(term);
      const start = Math.max(0, first - 6);
      const end = first + Math.max(28, term.length);
      best = {
        target,
        label,
        text: (start ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : ''),
      };
    }
    if (!best) break;
    results.push(best);
    const shown = best.text.toLowerCase();
    remaining = remaining.filter((word) => !shown.includes(word.term));
  }
  return results;
}

export function searchTerms(query: string) {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

export function recordSummary(record: LibraryRecord) {
  if (record.kind === 'note') return record.item.content;
  if (record.kind === 'recipe') return record.item.ingredients.join('、') || record.item.notes;
  if (record.item.masked) return '预览已隐藏';
  return record.item.description || record.item.attachmentName || '';
}
export function recordImage(record: LibraryRecord): string | undefined {
  if (record.kind === 'note') return record.item.photos?.[0]?.id;
  if (record.kind === 'recipe') {
    const cover = recipeCover(record.item);
    return cover.available ? cover.id : undefined;
  }
  if (record.kind === 'document' && !record.item.masked)
    return recordAttachments(record.item).find((file) => file.type.startsWith('image/'))?.id;
}
export function shortDate(value: number) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '日期未知';
  const today = new Date();
  if (date.toDateString() === today.toDateString())
    return (
      '今天 ' +
      new Intl.DateTimeFormat('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(date)
    );
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    ...(date.getFullYear() !== today.getFullYear() ? { year: 'numeric' as const } : {}),
  }).format(date);
}
