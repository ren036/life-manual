import { Bookmark, Mic } from 'lucide-react';
import { AttachmentPreview } from './AttachmentPreview';
import { dueLabel, dueStatus } from '../dueDates';
import { kindLabels, recordImage, recordSummary, shortDate, type LibraryRecord } from '../library';
export function RecordRow({
  record,
  onOpen,
  showKind = true,
}: {
  record: LibraryRecord;
  onOpen: (record: LibraryRecord) => void;
  showKind?: boolean;
}) {
  const image = recordImage(record);
  const summary = recordSummary(record).trim();
  const category = record.kind === 'note' ? record.item.mood : record.item.category;
  const defaultCategory = { note: '平静', document: '其他', recipe: '家常菜' }[record.kind];
  const showCategory = category && category !== defaultCategory;
  const expiry = record.kind === 'document' ? record.item.expiryDate : undefined;
  const saved =
    record.kind === 'recipe'
      ? record.item.favorite
      : record.kind === 'document'
        ? record.item.important
        : false;
  return (
    <button
      type="button"
      className={'record-row record-row--' + record.kind}
      onClick={() => onOpen(record)}
      aria-description={saved ? (record.kind === 'recipe' ? '已收藏' : '重要资料') : undefined}
      aria-label={'打开' + kindLabels[record.kind] + '：' + record.item.title}
    >
      <span className="record-copy">
        <span className="record-title-line">
          <span className="record-title">{record.item.title}</span>
          {saved && <Bookmark size={14} className="record-bookmark" aria-hidden="true" />}
        </span>
        {summary && summary !== record.item.title.trim() && (
          <span className="record-summary">{summary}</span>
        )}
        {(showKind || showCategory || record.kind !== 'recipe') && (
          <span className="record-meta">
            {showKind && <span>{kindLabels[record.kind]}</span>}
            {showCategory && <span>{category}</span>}
            {expiry ? (
              <span className={dueStatus(expiry) === 'overdue' ? 'record-overdue' : ''}>
                {dueLabel(expiry)}
              </span>
            ) : record.kind !== 'recipe' ? (
              <span>{shortDate(record.item.createdAt)}</span>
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
      {image && (
        <span className="record-thumbnail">
          <AttachmentPreview id={image} enabled alt="" fallback={null} />
        </span>
      )}
    </button>
  );
}
