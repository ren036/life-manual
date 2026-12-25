import { watchChanges } from '../storage/changes';
import { resetPageState } from './usePageState';
import { clearThumbnails } from '../thumbnails';
import { planOrganization } from '../categories';
import { useEffect, useState, useRef } from 'react';
import { bulkUpdateItems, loadAppData } from '../storage/database';
import type { Bookmark } from '../bookmarks';
import { toast } from '../toast';
import type { AddMode, AppData, TrashEntry, Recipe, DocumentItem, NoteEntry } from '../types';

type Data = AppData & { trashItems: TrashEntry[]; epoch: string | null; bookmarks: Bookmark[] };

export function useAppData() {
  const [data, setData] = useState<Data>({
    epoch: null,
    bookmarks: [],
    recipes: [],
    documents: [],
    tasks: [],
    notes: [],
    trashItems: [],
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const request = useRef(0);
  async function refresh() {
    const id = ++request.current;
    try {
      const next = await loadAppData();
      if (id !== request.current) return;
      setData(next);
      setLoadError(false);
    } catch (error) {
      if (id === request.current) setLoadError(true);
      throw error;
    } finally {
      if (id === request.current) setLoading(false);
    }
  }
  function retry() {
    setLoading(true);
    void refresh().catch(() => {});
  }

  function saved(item: Recipe | DocumentItem | NoteEntry) {
    const replace = <T extends { id: string }>(items: T[], next: T) => {
      const index = items.findIndex((row) => row.id === next.id);
      if (index < 0) return [next, ...items];
      const result = items.slice();
      result[index] = next;
      return result;
    };
    setData((current) => {
      if ('ingredients' in item) return { ...current, recipes: replace(current.recipes, item) };
      if ('description' in item) return { ...current, documents: replace(current.documents, item) };
      return { ...current, notes: replace(current.notes, item) };
    });
  }

  useEffect(() => {
    retry();
    return watchChanges((kind) => {
      if (kind === 'shopping') return;
      if (kind === 'reset') {
        resetPageState();
        clearThumbnails();
        retry();
      } else void refresh().catch(() => {});
    });
  }, []);

  async function organizeItems(
    mode: AddMode,
    ids: string[],
    category?: string,
    tags: string[] = [],
  ) {
    const selected = new Set(ids);
    const items = data[mode].filter((item) => selected.has(item.id));
    const plan = planOrganization(items, category, tags);
    if (plan.length) {
      try {
        await bulkUpdateItems(
          mode,
          plan.map((entry) => entry.updated),
          plan.map((entry) => entry.original),
        );
      } finally {
        await refresh();
      }
    }
    const skipped = selected.size - plan.length;
    toast('已整理 ' + plan.length + ' 项' + (skipped ? '，跳过 ' + skipped + ' 项' : ''));
  }

  return { ...data, loading, loadError, retry, refresh, saved, organizeItems };
}

export type AppStore = ReturnType<typeof useAppData>;
