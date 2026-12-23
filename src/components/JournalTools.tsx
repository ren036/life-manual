import { useRef, useState, useMemo } from 'react';
import { Button, FileButton, NativeSelect } from '@mantine/core';
import {
  Images,
  Mic,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  List,
  LayoutGrid,
} from 'lucide-react';
import type { NoteEntry } from '../types';
import {
  calendarDays,
  monthStats,
  journalMonths,
  journalLabel,
  shiftMonth,
  moodIcons,
  type NoteStart,
} from '../journal';
import { Drawer } from './BackLayers';
import { JournalReview } from './JournalReview';
import { errorToast } from '../toast';

export function QuickNote({
  onStart,
  date,
}: {
  onStart: (start: NoteStart) => void;
  date?: string;
}) {
  const reset = useRef<() => void>(null);
  return (
    <>
      <FileButton
        resetRef={reset}
        accept="image/*"
        multiple
        onChange={(files) => {
          reset.current?.();
          const photos = files.filter((f) => f.type.startsWith('image/'));
          if (photos.length) onStart({ date, photos });
          else if (files.length) errorToast('请选择可以识别的图片');
        }}
      >
        {(props) => (
          <button
            {...props}
            type="button"
            className="quick-note"
            aria-label="选照片写随记"
            title="选照片写随记"
          >
            <Images size={19} />
          </button>
        )}
      </FileButton>
      <button
        type="button"
        className="quick-note"
        aria-label="开始录音写随记"
        title="开始录音写随记"
        onClick={() => onStart({ date, voice: true })}
      >
        <Mic size={19} />
      </button>
    </>
  );
}

export function JournalTools({
  notes,
  today,
  active,
  onOpen,
  onSelect,
  onWrite,
}: {
  notes: NoteEntry[];
  today: string;
  active: string[];
  onOpen: (item: NoteEntry) => void;
  onSelect: (filters: string[], clearSearch?: boolean) => void;
  onWrite: (date: string) => void;
}) {
  const [month, setMonth] = useState('');
  const selected = active.find((f) => f.startsWith('day:'))?.slice(4);
  const current = today.slice(0, 7);
  const album = active.includes('photos');
  function select(filters: string[]) {
    setMonth('');
    onSelect(filters, true);
  }
  const stats = useMemo(() => (month ? monthStats(notes, month) : undefined), [notes, month]);
  const months = useMemo(
    () =>
      month
        ? [...new Set([current, month, ...journalMonths(notes).map(([key]) => key)])]
            .sort()
            .reverse()
        : [],
    [month, current, notes],
  );
  return (
    <>
      <div className="journal-tools">
        <button
          type="button"
          aria-pressed={!album}
          onClick={() => onSelect(active.filter((v) => v !== 'photos'))}
        >
          <List size={17} />
          时间轴
        </button>
        <button
          type="button"
          aria-pressed={album}
          onClick={() => onSelect(album ? active : [...active, 'photos'])}
        >
          <LayoutGrid size={16} />
          相册
        </button>
        <button
          type="button"
          onClick={() =>
            setMonth(
              selected?.slice(0, 7) ||
                active.find((f) => f.startsWith('month:'))?.slice(6) ||
                current,
            )
          }
        >
          <CalendarDays size={17} />
          日历
        </button>
        <JournalReview
          notes={notes}
          today={today}
          onOpen={onOpen}
          onFilter={(value) => select([value])}
        />
      </div>
      {month && stats && (
        <Drawer
          opened
          onClose={() => setMonth('')}
          position="bottom"
          size="min(88dvh,720px)"
          title="心情日历"
          radius="xl"
          closeButtonProps={{ 'aria-label': '关闭日历' }}
        >
          <div className="journal-calendar">
            <div className="journal-month">
              <button
                type="button"
                aria-label="上个月"
                disabled={month <= '0001-01'}
                onClick={() => setMonth(shiftMonth(month, -1))}
              >
                <ChevronLeft size={20} />
              </button>
              <NativeSelect
                aria-label="选择月份"
                data={months.map((m) => ({ value: m, label: journalLabel('month:' + m)! }))}
                value={month}
                onChange={(e) => setMonth(e.currentTarget.value)}
              />
              <button
                type="button"
                aria-label="下个月"
                disabled={month >= current}
                onClick={() => setMonth(shiftMonth(month, 1))}
              >
                <ChevronRight size={20} />
              </button>
              <button type="button" onClick={() => setMonth(current)}>
                本月
              </button>
            </div>
            <div className="journal-days">
              {Array.from('一二三四五六日').map((d) => (
                <small key={d}>{d}</small>
              ))}
              {calendarDays(month).map((day, i) => {
                if (!day) return <span key={i} />;
                const list = stats.days.get(day) ?? [];
                const mood = list[0]?.mood;
                return (
                  <button
                    key={day}
                    type="button"
                    data-today={day === today}
                    data-filled={!!list.length}
                    disabled={!list.length && day > today}
                    aria-pressed={day === selected}
                    aria-label={day + (list.length ? ' · ' + list.length + ' 篇随记' : ' · 写随记')}
                    onClick={() => {
                      select(['day:' + day]);
                      if (!list.length) onWrite(day);
                    }}
                  >
                    {Number(day.slice(8))}
                    <span>{mood ? moodIcons[mood] : ''}</span>
                  </button>
                );
              })}
            </div>
            <p>点心情查看当天记录，点空白日期补记。</p>
            <section className="journal-stats">
              <strong>
                记录了 {stats.days.size} 天 · {stats.entries} 篇随记
              </strong>
              <p>
                {stats.photos} 张照片 · {stats.audio} 段录音
              </p>
              <div>
                {[...stats.counts].map(([mood, count]) => (
                  <button
                    type="button"
                    key={mood}
                    onClick={() => select(['month:' + month, 'mood:' + mood])}
                  >
                    {moodIcons[mood]} {mood} {count}
                  </button>
                ))}
              </div>
            </section>
            <Button fullWidth disabled={!stats.entries} onClick={() => select(['month:' + month])}>
              查看这个月的随记
            </Button>
          </div>
        </Drawer>
      )}
    </>
  );
}
