import { useState } from 'react';
import { Bookmark, Mic, MapPin, ChevronRight } from 'lucide-react';
import { AttachmentGallery, useOpenAttachment } from './AttachmentViewer';
import { AttachmentPreview } from './AttachmentPreview';
import { Highlight, Excerpt } from './SearchMatches';
import { NoteAudio } from './NoteAudio';
import { dayLabel, noteDay, noteTime, moodIcons } from '../journal';
import type { NoteEntry, Attachment } from '../types';

type Star = (item: NoteEntry) => Promise<void>;
export function JournalStar({ note, onStar }: { note: NoteEntry; onStar: Star }) {
  const [saving, setSaving] = useState(false);
  return (
    <button
      type="button"
      className="journal-star"
      aria-label={note.favorite ? '取消收藏随记' : '收藏随记'}
      aria-pressed={!!note.favorite}
      disabled={saving}
      onClick={async () => {
        setSaving(true);
        try {
          await onStar(note);
        } finally {
          setSaving(false);
        }
      }}
    >
      <Bookmark size={19} fill={note.favorite ? 'currentColor' : 'none'} />
    </button>
  );
}

function PhotoWall({
  rows,
  onOpen,
}: {
  rows: { photo: Attachment; note: NoteEntry }[];
  onOpen: (item: NoteEntry) => void;
}) {
  const open = useOpenAttachment();
  return (
    <div className="journal-wall">
      {rows.map(({ photo, note }, i) => (
        <div key={note.id + '-' + photo.id}>
          <button
            type="button"
            onClick={() => open(photo)}
            aria-label={'查看照片 ' + (i + 1) + ' · ' + note.title}
          >
            <AttachmentPreview id={photo.id} enabled alt="" />
          </button>
          <button type="button" onClick={() => onOpen(note)} aria-label={'打开随记：' + note.title}>
            <span>{noteDay(note).replaceAll('-', '.')}</span>
            <ChevronRight size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}
function Photos({ note }: { note: NoteEntry }) {
  const open = useOpenAttachment();
  const photos = note.photos ?? [];
  const visible = photos.slice(0, 3);
  if (!visible.length) return null;
  return (
    <div className="journal-images" data-count={visible.length}>
      {visible.map((photo, i) => (
        <button
          type="button"
          key={photo.id}
          onClick={() => open(photo)}
          aria-label={note.title + ' · 查看照片 ' + (i + 1)}
        >
          <AttachmentPreview id={photo.id} alt="" enabled />
          {i === visible.length - 1 && photos.length > visible.length && (
            <strong>+{photos.length - visible.length}</strong>
          )}
        </button>
      ))}
    </div>
  );
}
export function JournalFeed({
  notes,
  today,
  album,
  terms,
  onStar,
  onOpen,
  onTag,
  chronological,
}: {
  notes: NoteEntry[];
  today: string;
  album: boolean;
  terms: string[];
  onStar: Star;
  onOpen: (item: NoteEntry) => void;
  onTag: (tag: string) => void;
  chronological: boolean;
}) {
  const [playing, setPlaying] = useState<string>();
  if (album) {
    const rows = notes.flatMap((note) => (note.photos ?? []).map((photo) => ({ photo, note })));
    return (
      <AttachmentGallery photos={rows.map((r) => r.photo)}>
        <PhotoWall rows={rows} onOpen={onOpen} />
      </AttachmentGallery>
    );
  }
  return (
    <div className="journal-feed">
      {notes.map((note, i) => {
        const day = noteDay(note);
        const label = dayLabel(day, today);
        const showDay = chronological && (i === 0 || day !== noteDay(notes[i - 1]));
        const lines = note.content.split('\n');
        const body =
          lines[0].trim() === note.title.trim() ? lines.slice(1).join('\n').trim() : note.content;
        return (
          <div className="journal-group" key={note.id}>
            {showDay && (
              <h2>
                <time dateTime={day}>{label}</time>
                <small>
                  {day &&
                    new Date(day + 'T12:00:00').toLocaleDateString('zh-CN', { weekday: 'long' })}
                </small>
              </h2>
            )}
            <article className="journal-card">
              <div className="journal-meta">
                <span className="journal-mood">
                  {moodIcons[note.mood]} {note.mood}
                </span>
                <time>
                  {!chronological && label + ' '}
                  {noteTime(note)}
                </time>
                {note.weather && <span>{note.weather}</span>}
                <JournalStar note={note} onStar={onStar} />
              </div>
              <button
                type="button"
                className="journal-text"
                aria-label={'打开随记：' + note.title}
                onClick={() => onOpen(note)}
              >
                <strong>
                  <Highlight text={note.title} terms={terms} />
                  <ChevronRight size={16} />
                </strong>
                {terms.length ? (
                  <Excerpt record={{ kind: 'note', item: note }} terms={terms} />
                ) : (
                  body && <span>{body}</span>
                )}
              </button>
              {!!note.photos?.length && (
                <AttachmentGallery photos={note.photos}>
                  <Photos note={note} />
                </AttachmentGallery>
              )}
              {note.audio && (
                <div className="journal-voice">
                  <button
                    type="button"
                    aria-expanded={playing === note.id}
                    onClick={() => setPlaying(playing === note.id ? undefined : note.id)}
                  >
                    <Mic size={15} />
                    {playing === note.id ? '收起录音' : '听录音'}
                    {note.audio.seconds ? ' · ' + note.audio.seconds + ' 秒' : ''}
                  </button>
                  {playing === note.id && <NoteAudio audio={note.audio} />}
                </div>
              )}
              {(note.place || !!note.tags?.length) && (
                <div className="journal-labels">
                  {note.place && (
                    <span>
                      <MapPin size={13} />
                      {note.place}
                    </span>
                  )}
                  {note.tags?.map((tag) => (
                    <button type="button" key={tag} onClick={() => onTag(tag)}>
                      #{tag}
                    </button>
                  ))}
                </div>
              )}
            </article>
          </div>
        );
      })}
    </div>
  );
}
