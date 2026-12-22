import { ActionIcon, Group, Text } from '@mantine/core';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { searchHits, type LibraryRecord, type SearchFocus } from '../library';

const Terms = createContext<string[]>([]);
export function Highlight({
  text,
  field,
  terms,
}: {
  text: string;
  field?: string;
  terms?: string[];
}) {
  const context = useContext(Terms);
  const words = terms ?? context;
  if (!words.length || !text) return text;
  const patterns = [...new Set(words.filter(Boolean))]
    .sort((a, b) => b.length - a.length)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!patterns.length) return text;
  // Treat punctuation as text and scan the OCR body once per render.
  const pattern = new RegExp('(' + patterns.join('|') + ')', 'giu');
  return (
    <>
      {text.split(pattern).map((part, index) =>
        index % 2 ? (
          <mark key={index} data-match={field}>
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

export function Excerpt({ record, terms }: { record: LibraryRecord; terms: string[] }) {
  return searchHits(record, terms).map((hit, i) =>
    hit.target === 'title' && record.item.title.length <= 12 ? null : (
      <span key={i} className="match-excerpt">
        <b>{hit.label}</b> <Highlight text={hit.text} terms={terms} />
      </span>
    ),
  );
}

export function useFileMatch(name: string) {
  const terms = useContext(Terms);
  return terms.some((word) => name.toLowerCase().includes(word));
}
export function FileMatch({ id, name }: { id: string; name: string }) {
  if (!useFileMatch(name)) return null;
  return (
    <span className="match-file">
      <Highlight field={'file:' + id} text={name} />
    </span>
  );
}

export function ReadingMatches({
  search,
  children,
}: {
  search?: SearchFocus;
  children: ReactNode;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(false);
  const [current, setCurrent] = useState(0);
  const [count, setCount] = useState(0);
  function move(index: number, initialTarget?: string) {
    const marks = Array.from(
      container.current?.querySelectorAll<HTMLElement>('mark[data-match]') ?? [],
    );
    setCount(marks.length);
    if (!marks.length) return;
    const target = initialTarget
      ? Math.max(
          0,
          marks.findIndex((mark) => mark.dataset.match === initialTarget),
        )
      : (index + marks.length) % marks.length;
    setCurrent(target);
    marks.forEach((mark, i) => mark.toggleAttribute('data-current', i === target));
    const active = marks[target];
    const details = active.closest('details');
    if (details) details.open = true;
    const rect = active.getBoundingClientRect();
    if (rect.top < 135 || rect.bottom > window.innerHeight - 100)
      active.scrollIntoView({ block: 'center' });
  }
  useEffect(() => {
    if (!search || hidden) return;
    // Let the page restore its previous scroll position before locating a new result.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => move(0, search.target));
    });
    return () => cancelAnimationFrame(frame);
  }, [search, hidden]);
  if (!search) return children;
  return (
    <Terms.Provider value={hidden ? [] : search.terms}>
      <div ref={container}>
        {!hidden && count > 0 && (
          <Group className="reading-matches" gap={4} wrap="nowrap">
            <Text size="sm" truncate flex={1}>
              {search.terms.join(' · ')}
            </Text>
            <Text size="xs" role="status">
              {current + 1} / {count}
            </Text>
            {count > 1 && (
              <>
                <ActionIcon
                  variant="subtle"
                  aria-label="上一个匹配"
                  size={36}
                  onClick={() => move(current - 1)}
                >
                  <ChevronUp size={18} />
                </ActionIcon>
                <ActionIcon
                  variant="subtle"
                  aria-label="下一个匹配"
                  size={36}
                  onClick={() => move(current + 1)}
                >
                  <ChevronDown size={18} />
                </ActionIcon>
              </>
            )}
            <ActionIcon
              variant="subtle"
              aria-label="关闭高亮"
              size={36}
              onClick={() => setHidden(true)}
            >
              <X size={16} />
            </ActionIcon>
          </Group>
        )}
        {children}
      </div>
    </Terms.Provider>
  );
}
