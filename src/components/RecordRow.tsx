import { noteDay } from '../journal';
import { Pin, EyeOff } from 'lucide-react';
import { Excerpt, Highlight } from './SearchMatches';
import {
  Bookmark,
  Mic,
  Files,
  FileText,
  FileSpreadsheet,
  NotebookPen,
  Utensils,
  Folder,
} from 'lucide-react';
import { AttachmentPreview } from './AttachmentPreview';
import { dueLabel, dueSoon, expiryGroup } from '../dueDates';
import { kindLabels, recordImage, recordSummary, shortDate, type LibraryRecord } from '../library';
function FileSymbol({ record }: { record: LibraryRecord }) {
  if (record.kind === 'recipe') return <Utensils size={22} />;
  if (record.kind === 'note') return <NotebookPen size={22} />;
  if (record.item.masked) return <EyeOff size={22} />;
  const { attachments, attachmentName } = record.item;
  const name = attachments?.[0]?.name || attachmentName;
  if (attachments && attachments.length > 1) return <Files size={24} />;
  if (!name) return <Folder size={24} fill="currentColor" fillOpacity={0.16} />;
  return /\.(xlsx?|csv)$/i.test(name) ? <FileSpreadsheet size={24} /> : <FileText size={24} />;
}
export function RecordRow({
  record,
  onOpen,
  showKind = true,
  terms = [],
  today,
}: {
  record: LibraryRecord;
  onOpen: (record: LibraryRecord) => void;
  showKind?: boolean;
  terms?: string[];
  today?: string;
}) {
  const image = recordImage(record);
  const summary = recordSummary(record).trim();
  const category = record.kind === 'note' ? record.item.mood : record.item.category;
  const defaultCategory = { note: '平静', document: '其他', recipe: '家常菜' }[record.kind];
  const showCategory = category && category !== defaultCategory;
  const expiry = record.kind === 'document' ? record.item.expiryDate : undefined;
  const expiryState = expiryGroup(expiry, today);
  const saved = record.kind === 'document' ? record.item.important : record.item.favorite;
  return (
    <button
      type="button"
      className={'record-row record-row--' + record.kind}
      onClick={() => onOpen(record)}
      aria-description={saved ? (record.kind === 'document' ? '重要资料' : '已收藏') : undefined}
      aria-label={'打开' + kindLabels[record.kind] + '：' + record.item.title}
    >
      <span
        className={'record-symbol record-symbol--' + record.kind}
        data-saved={saved || undefined}
        aria-hidden="true"
      >
        {image ? (
          <AttachmentPreview id={image} enabled alt="" fallback={<FileSymbol record={record} />} />
        ) : (
          <FileSymbol record={record} />
        )}
      </span>
      <span className="record-copy">
        <span className="record-title-line">
          <span className="record-title">
            <Highlight text={record.item.title} terms={terms} />
          </span>
          {record.kind === 'document' && record.item.pinned && (
            <Pin className="record-bookmark" size={15} aria-label="已置顶" />
          )}
          {saved && (
            <Bookmark
              size={14}
              fill="currentColor"
              className="record-bookmark"
              aria-hidden="true"
            />
          )}
        </span>
        {terms.length > 0 && !(record.kind === 'document' && record.item.masked) ? (
          <Excerpt record={record} terms={terms} />
        ) : (
          summary &&
          summary !== record.item.title.trim() && <span className="record-summary">{summary}</span>
        )}
        {(showKind || showCategory || record.kind !== 'recipe') && (
          <span className="record-meta">
            {showKind && <span>{kindLabels[record.kind]}</span>}
            {showCategory && <span className="record-category">{category}</span>}
            {expiry ? (
              <span data-expiry={expiryState} data-urgent={dueSoon(expiry, today) || undefined}>
                {dueLabel(expiry, today)}
              </span>
            ) : record.kind !== 'recipe' ? (
              <span>
                {record.kind === 'note' && record.item.entryDate
                  ? noteDay(record.item)
                  : shortDate(record.item.createdAt)}
              </span>
            ) : null}
            {record.kind === 'note' && record.item.audio && (
              <span className="record-audio">
                <Mic size={12} aria-hidden="true" />
                语音
              </span>
            )}
          </span>
        )}
      </span>
    </button>
  );
}
