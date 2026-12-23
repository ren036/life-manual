import { Button, Group, Stack, Text } from '@mantine/core';
import { CalendarDays, History, Images, Shuffle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Drawer } from './BackLayers';
import type { NoteEntry } from '../types';
import { journalLabel, journalMonths, journalMatch, noteDay, compareNotes } from '../journal';
import { AttachmentPreview } from './AttachmentPreview';

export function JournalReview({
  notes,
  today,
  onFilter,
  onOpen,
}: {
  notes: NoteEntry[];
  today: string;
  onFilter: (filter: string) => void;
  onOpen: (note: NoteEntry) => void;
}) {
  const [open, setOpen] = useState(false);
  const months = useMemo(() => (open ? journalMonths(notes) : []), [open, notes]);
  const memorable = notes.filter((note) => journalMatch(note, 'anniversary', today));
  const photos = useMemo(
    () => notes.filter((note) => note.photos?.length).sort(compareNotes),
    [notes],
  );
  const select = (filter: string) => {
    setOpen(false);
    onFilter(filter);
  };
  const read = (note: NoteEntry) => {
    setOpen(false);
    onOpen(note);
  };
  return (
    <>
      <button
        className="journal-review"
        aria-label="随记回顾"
        type="button"
        onClick={() => setOpen(true)}
      >
        <History size={18} />
        回顾
        {memorable.length > 0 && <i aria-label="有往年今天的随记" />}
      </button>
      {open && (
        <Drawer
          opened
          onClose={() => setOpen(false)}
          title="随记回顾"
          position="bottom"
          size="min(82dvh,650px)"
          radius="lg"
          closeButtonProps={{ 'aria-label': '关闭回顾' }}
        >
          <Stack maw={600} mx="auto" gap="lg" pb="xl">
            <Group gap="sm" grow>
              <Button
                variant="light"
                leftSection={<Shuffle size={16} />}
                onClick={() => read(notes[Math.floor(Math.random() * notes.length)])}
              >
                随机读一篇
              </Button>
              <Button
                variant="light"
                disabled={!photos.length}
                leftSection={<Images size={16} />}
                onClick={() => select('photos')}
              >
                照片随记
              </Button>
            </Group>
            {memorable.length > 0 && (
              <section>
                <Text fw={650} mb="xs">
                  往年今天
                </Text>
                {memorable.slice(0, 3).map((note) => (
                  <button
                    type="button"
                    className="review-memory"
                    key={note.id}
                    onClick={() => read(note)}
                  >
                    <time>{noteDay(note).slice(0, 4)} 年</time>
                    <span>{note.title}</span>
                  </button>
                ))}
                {memorable.length > 3 && (
                  <Button variant="subtle" onClick={() => select('anniversary')}>
                    查看全部 {memorable.length} 篇
                  </Button>
                )}
              </section>
            )}
            {photos.length > 0 && (
              <section>
                <Text fw={650} mb="sm">
                  最近的照片
                </Text>
                <div className="review-photos">
                  {photos.slice(0, 4).map((note) => (
                    <button
                      type="button"
                      key={note.id}
                      aria-label={'回顾照片：' + note.title}
                      onClick={() => read(note)}
                    >
                      <AttachmentPreview id={note.photos![0].id} enabled alt="" />
                    </button>
                  ))}
                </div>
              </section>
            )}
            <section>
              <Group gap="xs" mb="sm">
                <CalendarDays size={17} />
                <Text fw={650}>按月回顾</Text>
              </Group>
              <div className="review-months">
                {months.map(([key, count]) => (
                  <button type="button" key={key} onClick={() => select('month:' + key)}>
                    {journalLabel('month:' + key)}
                    <small>{count} 篇</small>
                  </button>
                ))}
              </div>
            </section>
          </Stack>
        </Drawer>
      )}
    </>
  );
}
