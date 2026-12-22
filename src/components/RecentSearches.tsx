import { useLocalStorage } from '@mantine/hooks';
import { History } from 'lucide-react';
import { searchKeys } from '../preferences';

export function useRecentSearches(scope: keyof typeof searchKeys) {
  const [items, setItems, clear] = useLocalStorage<string[]>({
    key: searchKeys[scope],
    defaultValue: [],
    getInitialValueInEffect: false,
  });
  function remember(query: string) {
    const word = query.trim().replace(/\s+/g, ' ');
    if (!word || word.length > 80) return;
    setItems((prev) =>
      [word, ...prev.filter((v) => v.toLowerCase() !== word.toLowerCase())].slice(0, 6),
    );
  }
  return { items, remember, clear };
}

export function RecentSearches({
  history,
  onPick,
}: {
  history: ReturnType<typeof useRecentSearches>;
  onPick: (query: string) => void;
}) {
  if (!history.items.length) return null;
  return (
    <div className="recent-searches" role="group" aria-label="最近搜索">
      <History size={16} aria-hidden="true" />
      <div>
        {history.items.map((item) => (
          <button key={item} type="button" title={item} onClick={() => onPick(item)}>
            {item}
          </button>
        ))}
      </div>
      <button type="button" aria-label="清空最近搜索" onClick={history.clear}>
        清空
      </button>
    </div>
  );
}
