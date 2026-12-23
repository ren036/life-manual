import { noteDay, noteTime, moodIcons } from '../journal';
import { JournalStar } from '../components/JournalFeed';
import { FileMatch, Highlight } from '../components/SearchMatches';
import { DetailAttachment } from '../components/DetailAttachment';
import { SimpleGrid } from '@mantine/core';
import { NoteAudio } from '../components/NoteAudio';
import { AudioLines, NotebookPen } from 'lucide-react';

import type { NoteEntry } from '../types';
export function NoteDetailPage({
  note,
  onStar,
}: {
  note: NoteEntry;
  onStar: (item: NoteEntry) => Promise<void>;
}) {
  const lines = note.content.split('\n');
  const body =
    lines[0].trim() === note.title.trim() ? lines.slice(1).join('\n').trim() : note.content;
  return (
    <article className="note-detail">
      <div className="detail-kicker">
        <NotebookPen size={15} />
        随记
        <span className="tiny-dot" />
        <span className="note-mood">
          {moodIcons[note.mood]} <Highlight field="mood" text={note.mood} />
        </span>
        <JournalStar note={note} onStar={onStar} />
      </div>
      <h1>
        <Highlight field="title" text={note.title} />
      </h1>
      <p className="detail-date">
        <Highlight field="date" text={noteDay(note) || '日期未知'} /> {noteTime(note)}
        {note.weather && (
          <>
            {' '}
            · <Highlight field="weather" text={note.weather} />
          </>
        )}
        {note.place && (
          <>
            {' '}
            · <Highlight field="place" text={note.place} />
          </>
        )}
      </p>
      {!!note.tags?.length && (
        <div className="journal-labels">
          {note.tags.map((tag) => (
            <span key={tag}>
              <Highlight field="tag" text={'#' + tag} />
            </span>
          ))}
        </div>
      )}
      {body && (
        <div className="note-body">
          <Highlight field="body" text={body} />
        </div>
      )}
      {!!note.photos?.length && (
        <SimpleGrid cols={{ base: 1, sm: note.photos.length > 1 ? 2 : 1 }} mb="xl" spacing="md">
          {note.photos.map((photo) => (
            <DetailAttachment key={photo.id} attachment={photo} />
          ))}
        </SimpleGrid>
      )}
      {note.audio && (
        <section className="detail-section">
          <h2>
            <AudioLines size={18} />
            语音记录
          </h2>
          <FileMatch {...note.audio} />
          <NoteAudio key={note.audio.id} audio={note.audio} />
        </section>
      )}
    </article>
  );
}
