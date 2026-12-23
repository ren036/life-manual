import { DocumentFolders, useRecentDocuments } from '../components/DocumentCabinet';
import { folderFor, folders, inCabinet } from '../documentCabinet';
import { RecentSearches, useRecentSearches } from '../components/RecentSearches';
import { useBackLayer } from '../hooks/useBackLayer';
import { toggleFilter } from '../filters';
import { JournalTools, QuickNote } from '../components/JournalTools';
import { JournalFeed } from '../components/JournalFeed';
import { journalLabel, journalMatch, compareNotes, type NoteStart } from '../journal';
import { Drawer } from '../components/BackLayers';
import { RecipeIdeas, type SaveIdea } from '../components/RecipeIdeas';
import { RecipePicker } from '../components/RecipePicker';
import { ActionIcon, Button, Radio, TextInput } from '@mantine/core';
import {
  CalendarClock,
  FolderPlus,
  PenLine,
  ChevronRight,
  ChevronDown,
  Check,
  Plus,
  Search,
  Shuffle,
  ShoppingCart,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { PageHeading } from '../components/PageHeading';
import { RecipeCard } from '../components/RecipeCard';
import { LibraryIllustration } from '../components/LibraryIllustration';
import { RecordRow } from '../components/RecordRow';
import { errorToast } from '../toast';
import { useShoppingList } from '../hooks/useShoppingList';
import { ShoppingListDrawer } from '../components/ShoppingListDrawer';
import { expiryGroup, dueSoon } from '../dueDates';
import { usePageState } from '../hooks/usePageState';
import {
  kindLabels,
  libraryKey,
  libraryRecords,
  recordText,
  searchTerms,
  searchHits,
  type SearchFocus,
  type LibraryRecord,
} from '../library';
import type { AppData, NoteEntry } from '../types';

const collections = {
  all: {
    title: '全部记录',
    search: '搜索菜谱、资料和随记',
    empty: '暂无记录',
  },
  recipe: {
    title: '我的菜谱',
    search: '搜索菜名、食材或做法',
    empty: '暂无菜谱',
    add: '记菜谱',
  },
  document: {
    title: '我的资料',
    search: '搜索资料、文件名或识别文字',
    empty: '暂无资料',
    add: '存资料',
  },
  note: {
    title: '我的随记',
    search: '搜索随记、地点或标签',
    empty: '暂无随记',
    add: '写随记',
  },
} as const;
type Kind = keyof typeof collections;
type Sort = 'recent' | 'name';
type Option = { value: string; label: string };

function filterOptions(kind: Kind, records: LibraryRecord[]): Option[] {
  const options = new Map([['all', '全部记录']]);
  if (kind === 'recipe') {
    options.set('special:favorite', '收藏');
    options.set('special:cooked', '做过');
    options.set('special:uncooked', '没做过');
  }
  if (kind === 'document') {
    options.set('recent-docs', '最近查看');
    options.set('pinned', '已置顶');
  }
  if (kind === 'all' || kind === 'document') {
    options.set('saved', kind === 'all' ? '重要与收藏' : '重要资料');
    options.set('week', '7 天内到期');
    options.set('expiring', '30 天内到期');
    options.set('expired', '已过期');
  }
  if (kind === 'note') {
    options.set('starred', '收藏');
    options.set('photos', '有照片的随记');
    options.set('voice', '有录音的随记');
  }
  const categories = new Map<string, string>();
  const tags = new Map<string, string>();
  for (const record of records) {
    if (record.kind === 'note') {
      categories.set('mood:' + record.item.mood, '心情 · ' + record.item.mood);
    } else {
      categories.set('category:' + record.item.category, record.item.category);
      if (record.kind === 'document' && record.item.masked) continue;
    }
    for (const tag of record.item.tags || []) tags.set('tag:' + tag, '#' + tag);
  }
  return [...options, ...categories, ...tags].map(([value, label]) => ({ value, label }));
}

function matchesFilter(record: LibraryRecord, filter: string, today: string) {
  if (journalLabel(filter))
    return record.kind === 'note' && journalMatch(record.item, filter, today);
  switch (filter) {
    case 'all':
      return true;
    case 'pinned':
      return record.kind === 'document' && !!record.item.pinned;
    case 'saved':
      return record.kind === 'document'
        ? record.item.important
        : record.kind === 'recipe' && record.item.favorite;
    case 'week':
      return record.kind === 'document' && dueSoon(record.item.expiryDate, today);
    case 'expiring':
    case 'expired':
      return record.kind === 'document' && expiryGroup(record.item.expiryDate, today) === filter;
    case 'special:favorite':
      return record.kind === 'recipe' && record.item.favorite;
    case 'special:cooked':
      return record.kind === 'recipe' && !!record.item.cookingRecords?.length;
    case 'special:uncooked':
      return record.kind === 'recipe' && !record.item.cookingRecords?.length;
    default:
      if (filter.startsWith('mood:'))
        return record.kind === 'note' && record.item.mood === filter.slice(5);
      if (filter.startsWith('cabinet:'))
        return record.kind === 'document' && folderFor(record.item) === filter.slice(8);
      if (record.kind === 'document' && record.item.masked && filter.startsWith('tag:'))
        return false;
      if (filter.startsWith('category:'))
        return record.kind !== 'note' && record.item.category === filter.slice(9);
      return filter.startsWith('tag:') && record.item.tags?.includes(filter.slice(4));
  }
}

interface Props {
  onSaveIdea: SaveIdea;
  today: string;
  data: Pick<AppData, 'recipes' | 'documents' | 'notes'>;
  onOpen: (record: LibraryRecord, search?: SearchFocus) => void;
  onAdd: (kind: Kind, category?: string) => void;
  onNewNote: (start: NoteStart) => void;
  onStarNote: (note: NoteEntry) => Promise<void>;
}

function collectionSummary(kind: Kind, data: Props['data']) {
  const { recipes, documents, notes } = data;
  switch (kind) {
    case 'recipe': {
      if (!recipes.length) return '把喜欢的味道记下来。';
      const count = recipes.reduce((n, item) => n + (item.cookingRecords?.length ?? 0), 0);
      return `收录 ${recipes.length} 道菜谱，已下厨 ${count} 次`;
    }
    case 'document':
      return documents.length ? `已收好 ${documents.length} 份资料` : '收好票据、证件和说明书。';
    case 'note':
      return notes.length ? `已写下 ${notes.length} 篇随记` : '留住今天的小事。';
    case 'all':
      return undefined;
  }
}

export function RecordsPage({
  data,
  today,
  onOpen,
  onAdd,
  onSaveIdea,
  onNewNote,
  onStarNote,
}: Props) {
  const history = useRecentSearches('records');
  const [params] = useSearchParams();
  const { recent, clear: clearRecent } = useRecentDocuments();
  const cabinet = useMemo(
    () => data.documents.filter((d) => inCabinet(d, [], '')),
    [data.documents],
  );
  const weekCount = cabinet.filter((doc) => dueSoon(doc.expiryDate, today)).length;
  const expiringCount = useMemo(
    () => cabinet.filter((doc) => expiryGroup(doc.expiryDate, today) === 'expiring').length,
    [cabinet, today],
  );
  const { key: locationKey } = useLocation();
  const requested = params.get('type');
  const kind =
    requested === 'recipe' || requested === 'document' || requested === 'note' ? requested : 'all';
  const collection = collections[kind];
  const [scope, setScope] = usePageState<Kind>('library:scope', 'all');
  const global = kind === 'all';
  const type = global ? scope : kind;
  const filterKey = global ? 'search:' + scope : kind;
  const [queries, setQueries] = usePageState<Partial<Record<Kind, string>>>('library:queries', {});
  const [sorts, setSorts] = usePageState<Partial<Record<Kind, Sort>>>('library:sorts', {});
  const sort = sorts[kind] ?? 'recent';
  const [filters, setFilters] = usePageState<Partial<Record<string, string[]>>>(
    'library:facets',
    {},
  );
  const [limits, setLimits] = usePageState<Partial<Record<Kind, number>>>('library:limits', {});
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');
  const [selectingNow, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = usePageState<string[]>('shopping:selected', []);
  const [picking, setPicking] = useState(false);
  const shopping = useShoppingList();
  const input = useRef<HTMLInputElement>(null);

  const searchRequested = params.has('search');
  useEffect(() => {
    if (searchRequested && window.scrollY < 100) input.current?.focus({ preventScroll: true });
  }, [locationKey, searchRequested]);

  useEffect(() => {
    setPicking(false);
    setSelecting(false);
    shopping.setOpen(false);
    setFilterOpen(false);
  }, [kind]);

  const query = queries[kind] ?? '';
  const active = useMemo(() => filters[filterKey] ?? [], [filters, filterKey]);
  const category =
    kind === 'document'
      ? active.find((v) => /^(cabinet|category):/.test(v))?.replace(/^[^:]+:/, '')
      : undefined;
  const entryDate =
    kind === 'note' ? active.find((v) => v.startsWith('day:'))?.slice(4) : undefined;
  const album = kind === 'note' && active.includes('photos');
  const visibleFilters = album ? active.filter((v) => v !== 'photos') : active;
  const byRecent = active.includes('recent-docs');
  const byExpiry = active.some((v) => v === 'week' || v === 'expiring');
  const selected = (v: string) => (v === 'all' ? !active.length : active.includes(v));
  const limit = limits[kind] ?? 40;
  const selecting = kind === 'recipe' && selectingNow;
  function leaveSelection() {
    setSelecting(false);
    shopping.setOpen(true);
  }
  useBackLayer(selecting, leaveSelection);
  const narrowed = !!query.trim() || active.length > 0 || (global && type !== 'all');
  const setLimit = (value: number) => setLimits((current) => ({ ...current, [kind]: value }));

  function setQuery(value: string) {
    setQueries((current) => ({ ...current, [kind]: value }));
    setLimit(40);
  }

  function setSort(value: Sort) {
    setSorts((current) => ({ ...current, [kind]: value }));
    setLimit(40);
  }

  function setFilter(value: string) {
    setFilters((current) => ({
      ...current,
      [filterKey]: toggleFilter(current[filterKey] ?? [], value),
    }));
    setLimit(40);
  }

  function chooseRecord(record: LibraryRecord) {
    if (!selecting) {
      if (global) history.remember(query);
      const [hit] = searchHits(record, terms);
      onOpen(record, hit ? { target: hit.target, terms } : undefined);
      return;
    }
    const { id } = record.item;
    setSelectedIds((ids) => {
      return ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id];
    });
  }

  const records = useMemo(
    () => libraryRecords(data).filter((record) => type === 'all' || record.kind === type),
    [data.recipes, data.documents, data.notes, type],
  );
  const options = useMemo(
    () => (type === 'all' ? [{ value: 'all', label: '全部类型' }] : filterOptions(type, records)),
    [type, records],
  );
  const searching = !!query.trim();
  const index = useMemo(
    () => (searching ? records.map((record) => recordText(record).toLowerCase()) : []),
    [records, searching],
  );
  const filterLabel = (v: string) =>
    folders.find(([name]) => v === 'cabinet:' + name)?.[1] ??
    journalLabel(v) ??
    options.find((o) => o.value === v)?.label ??
    v.split(':').slice(1).join(':');
  const activeFilter = active.map(filterLabel).join('、');
  const quickOptions = options
    .filter(
      (option) =>
        ['all', 'recent-docs', 'starred', 'voice', 'saved', 'expiring', 'expired'].includes(
          option.value,
        ) ||
        option.value.startsWith('special:') ||
        (kind !== 'note' && option.value.startsWith('mood:')),
    )
    .map((option) => ({
      ...option,
      label:
        option.value === 'voice'
          ? '录音'
          : option.value === 'expiring'
            ? '即将到期'
            : option.value === 'saved' && type === 'document'
              ? '重要'
              : option.label.replace(/^心情 · /, ''),
    }));
  const matchingOptions = options.filter((option) =>
    option.label.toLowerCase().includes(filterQuery.trim().toLowerCase()),
  );
  const terms = searchTerms(query);
  const shown = useMemo(
    () =>
      records
        .filter(
          (record, i) =>
            (kind !== 'document' ||
              record.kind !== 'document' ||
              inCabinet(record.item, active, query)) &&
            active.every((v) =>
              v === 'recent-docs'
                ? recent.includes(record.item.id)
                : matchesFilter(record, v, today),
            ) &&
            terms.every((term) => index[i].includes(term)),
        )
        .sort((a, b) => {
          if (kind === 'note' && a.kind === 'note' && b.kind === 'note' && sort === 'recent')
            return compareNotes(a.item, b.item);
          if (byRecent) return recent.indexOf(a.item.id) - recent.indexOf(b.item.id);
          if (
            kind === 'document' &&
            !byExpiry &&
            sort === 'recent' &&
            a.kind === 'document' &&
            b.kind === 'document'
          ) {
            const pin = Number(!!b.item.pinned) - Number(!!a.item.pinned);
            if (pin) return pin;
          }
          return byExpiry && a.kind === 'document' && b.kind === 'document'
            ? (a.item.expiryDate ?? '').localeCompare(b.item.expiryDate ?? '')
            : sort === 'name'
              ? a.item.title.localeCompare(b.item.title, 'zh-CN')
              : b.item.createdAt - a.item.createdAt;
        }),
    [records, index, query, sort, active, today, byExpiry, kind, byRecent, recent],
  );
  const FirstIcon = kind === 'note' ? PenLine : FolderPlus;
  const emptyCollection = !shown.length && !narrowed;
  const selectedRecipes = data.recipes.filter((recipe) => selectedIds.includes(recipe.id));

  return (
    <div className="records-page" data-collection={kind}>
      <div className="book-cover" data-illustrated={(!global && !selecting) || undefined}>
        <PageHeading
          description={
            selecting ? undefined : collectionSummary(kind, { ...data, documents: cabinet })
          }
          title={selecting ? '选菜买菜' : collection.title}
          count={global ? shown.length : undefined}
          unit={{ recipe: '道', document: '份', note: '篇', all: '条' }[kind]}
          action={
            selecting ? (
              <button type="button" className="library-cancel" onClick={leaveSelection}>
                返回清单
              </button>
            ) : (
              'add' in collection && (
                <div className="library-heading-actions">
                  {kind === 'recipe' && (
                    <button
                      type="button"
                      className="market-button"
                      aria-label="采购清单"
                      onClick={() => shopping.setOpen(true)}
                      disabled={!shopping.list}
                    >
                      <ShoppingCart size={18} />
                      <span>采购清单</span>
                    </button>
                  )}

                  <Button
                    className="library-add"
                    size="sm"
                    leftSection={<Plus size={17} aria-hidden="true" />}
                    onClick={() =>
                      kind === 'note' ? onNewNote({ date: entryDate }) : onAdd(kind, category)
                    }
                  >
                    {entryDate ? '补记这天' : collection.add}
                  </Button>
                  {kind === 'note' && <QuickNote date={entryDate} onStart={onNewNote} />}
                </div>
              )
            )
          }
        />
        {!global && !selecting && (
          <img className="book-art" src={'/studio/' + kind + '.webp'} alt="" />
        )}
      </div>
      {kind === 'document' && expiringCount > 0 && !narrowed && (
        <div className="expiry-actions">
          <button type="button" className="expiry-notice" onClick={() => setFilter('expiring')}>
            <CalendarClock size={18} aria-hidden="true" />
            <span>
              {weekCount
                ? '30 天内到期 · ' + expiringCount + ' 份'
                : expiringCount + ' 份资料将在 30 天内到期'}
            </span>
            {!weekCount && '查看'} <ChevronRight size={16} aria-hidden="true" />
          </button>
          {!!weekCount && (
            <button type="button" className="week-notice" onClick={() => setFilter('week')}>
              7 天内 · {weekCount} 份
            </button>
          )}
        </div>
      )}
      {kind === 'recipe' && !selecting && shopping.list?.items.some((row) => !row.checked) && (
        <button type="button" className="shopping-resume" onClick={() => shopping.setOpen(true)}>
          <ShoppingCart size={16} />
          采购清单 · {shopping.list.items.filter((row) => !row.checked).length} 项待买
          <ChevronRight size={15} />
        </button>
      )}
      {kind === 'note' && data.notes.length > 0 && (
        <JournalTools
          notes={data.notes}
          active={active}
          today={today}
          onOpen={(item) => onOpen({ kind: 'note', item })}
          onWrite={(date) => onNewNote({ date })}
          onSelect={(values, clearSearch) => {
            if (clearSearch) setQuery('');
            setFilters((current) => ({ ...current, [filterKey]: values }));
            setLimit(40);
          }}
        />
      )}
      <div className="library-browser">
        {(!emptyCollection || kind === 'all' || kind === 'document') && (
          <>
            <div className="library-controls">
              <TextInput
                className="library-search"
                ref={input}
                enterKeyHint="search"
                autoComplete="off"
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing) return;
                  if (event.key === 'Enter') {
                    if (global) history.remember(query);
                    event.currentTarget.blur();
                  }
                  if (event.key === 'Escape') setQuery('');
                }}
                aria-label={kind === 'all' ? collection.search : '搜索' + kindLabels[kind]}
                placeholder={collection.search}
                aria-description="用空格分隔多个关键词，查找同时包含这些词的记录"
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
                leftSection={<Search size={17} aria-hidden="true" />}
                rightSection={
                  query ? (
                    <ActionIcon
                      variant="subtle"
                      color="gray"
                      onClick={() => setQuery('')}
                      aria-label="清除搜索"
                    >
                      <X size={16} />
                    </ActionIcon>
                  ) : null
                }
              />
              <button
                type="button"
                className="library-icon-button library-filter"
                aria-label={!active.length ? '筛选与排序' : '筛选与排序：' + activeFilter}
                aria-haspopup="dialog"
                data-active={active.length > 0 || sort !== 'recent' || undefined}
                title="筛选与排序"
                onClick={() => {
                  setFilterQuery('');
                  setFilterOpen(true);
                }}
              >
                <SlidersHorizontal size={18} aria-hidden="true" />
                <span>筛选与排序</span>
              </button>
            </div>
            {kind === 'document' && (
              <DocumentFolders items={data.documents} active={active} onSelect={setFilter} />
            )}
            {global && !searching && <RecentSearches history={history} onPick={setQuery} />}
            {global && (
              <div className="library-tabs scope-tabs" role="group" aria-label="记录类型">
                {(['all', 'recipe', 'document', 'note'] as const).map((value) => (
                  <button
                    type="button"
                    key={value}
                    aria-pressed={scope === value}
                    onClick={() => {
                      setScope(value);
                      setLimit(40);
                    }}
                  >
                    {value === 'all' ? '全部' : kindLabels[value]}
                  </button>
                ))}
              </div>
            )}
            {type !== 'all' && (
              <div className="library-viewbar">
                <div className="library-tabs" role="group" aria-label="快捷筛选">
                  {quickOptions.map((option) => (
                    <button
                      type="button"
                      key={option.value}
                      aria-pressed={
                        option.value === 'all' ? !visibleFilters.length : selected(option.value)
                      }
                      onClick={() => {
                        if (album && option.value === 'all') {
                          setFilters((current) => ({ ...current, [filterKey]: ['photos'] }));
                          setLimit(40);
                        } else setFilter(option.value);
                      }}
                    >
                      {option.value === 'all' ? (global ? '不限' : '全部') : option.label}
                    </button>
                  ))}
                </div>
                {kind === 'note' && (
                  <label className="journal-mood-filter">
                    <select
                      className="journal-choose-mood"
                      aria-label="按心情筛选"
                      value={active.find((v) => v.startsWith('mood:')) ?? ''}
                      onChange={(event) => {
                        const value =
                          event.currentTarget.value || active.find((v) => v.startsWith('mood:'));
                        if (value) setFilter(value);
                      }}
                    >
                      <option value="">全部心情</option>
                      {options
                        .filter((o) => o.value.startsWith('mood:'))
                        .map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.value.slice(5)}
                          </option>
                        ))}
                    </select>
                    <ChevronDown size={15} aria-hidden="true" />
                  </label>
                )}
                {kind === 'recipe' && records.length > 0 && !selecting && (
                  <button className="pick-recipe" type="button" onClick={() => setPicking(true)}>
                    <Shuffle size={15} />
                    今天吃什么
                  </button>
                )}
              </div>
            )}
          </>
        )}
        {picking && kind === 'recipe' && (
          <RecipePicker
            recipes={data.recipes}
            filtered={
              narrowed
                ? shown.flatMap((record) => (record.kind === 'recipe' ? [record.item] : []))
                : undefined
            }
            onClose={() => setPicking(false)}
            onOpen={(item) => {
              setPicking(false);
              onOpen({ kind: 'recipe', item });
            }}
          />
        )}
        {visibleFilters.length > 0 && (
          <div className="library-active-filter">
            {byRecent && recent.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  clearRecent();
                  setFilter('recent-docs');
                }}
              >
                清空查看记录
              </button>
            )}
            {visibleFilters.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setFilter(v)}
                aria-label={'清除筛选：' + filterLabel(v)}
              >
                <span>{filterLabel(v)}</span>
                <X size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        <div className="library-announcement" role="status">
          <span>
            {narrowed
              ? `找到 ${shown.length} 条记录`
              : `共 ${shown.length} ${kind === 'recipe' ? '道菜谱' : kind === 'note' ? '篇随记' : kind === 'document' ? '份资料' : '条记录'}`}
          </span>
        </div>
        {emptyCollection && kind !== 'all' ? (
          kind === 'recipe' ? null : (
            <button
              type="button"
              className="collection-empty first-record"
              onClick={() => onAdd(kind, category)}
            >
              <FirstIcon size={49} aria-hidden="true" />
              <span>
                <strong>{kind === 'note' ? '写下第一篇随记' : '存入第一份资料'}</strong>
                {kind === 'note' ? '写几句话，配上照片或录音。' : '上传照片或文件，设置到期提醒。'}
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          )
        ) : shown.length > 0 ? (
          kind === 'note' ? (
            <JournalFeed
              notes={shown
                .slice(0, limit)
                .flatMap((record) => (record.kind === 'note' ? [record.item] : []))}
              today={today}
              album={album}
              terms={terms}
              onOpen={(item) => chooseRecord({ kind: 'note', item })}
              onStar={onStarNote}
              onTag={(tag) => setFilter('tag:' + tag)}
              chronological={sort === 'recent'}
            />
          ) : kind === 'recipe' ? (
            <div className="recipe-list">
              {shown
                .slice(0, limit)
                .map((record) =>
                  record.kind === 'recipe' ? (
                    <RecipeCard
                      key={record.item.id}
                      recipe={record.item}
                      terms={terms}
                      onClick={() => chooseRecord(record)}
                      selected={selecting ? selectedIds.includes(record.item.id) : undefined}
                    />
                  ) : null,
                )}
            </div>
          ) : (
            <div className="record-list">
              {shown.slice(0, limit).map((record) => (
                <RecordRow
                  key={libraryKey(record)}
                  record={record}
                  onOpen={chooseRecord}
                  terms={terms}
                  showKind={kind === 'all'}
                  today={today}
                />
              ))}
            </div>
          )
        ) : (
          <div
            className="empty-library collection-empty"
            data-empty-collection={emptyCollection || undefined}
          >
            {narrowed ? (
              <Search size={40} strokeWidth={1.2} aria-hidden="true" />
            ) : (
              <LibraryIllustration kind="all" />
            )}
            <h2>
              {album && !searching && active.length === 1
                ? '还没有照片随记'
                : byRecent && !recent.length
                  ? '暂无查看记录'
                  : narrowed
                    ? '没有匹配的记录'
                    : collection.empty}
            </h2>
            {album && !searching && (
              <Button onClick={() => onNewNote({ date: entryDate })}>写照片随记</Button>
            )}
            {category && !searching && (
              <Button onClick={() => onAdd('document', category)}>存入{category}</Button>
            )}
            {narrowed ? (
              <Button
                variant="subtle"
                onClick={() => {
                  setQuery('');
                  setFilter('all');
                  if (global) setScope('all');
                }}
              >
                清除搜索与筛选
              </Button>
            ) : kind === 'all' ? (
              <div className="library-start-options">
                <button type="button" onClick={() => onAdd('recipe')}>
                  记菜谱
                </button>
                <button type="button" onClick={() => onAdd('document')}>
                  存资料
                </button>
                <button type="button" onClick={() => onAdd('note')}>
                  写随记
                </button>
              </div>
            ) : null}
          </div>
        )}
        {shown.length > limit && (
          <Button variant="subtle" fullWidth onClick={() => setLimit(limit + 40)}>
            再显示 40 条
          </Button>
        )}
      </div>
      {kind === 'recipe' && !narrowed && !selecting && (
        <RecipeIdeas
          onSave={onSaveIdea}
          recipes={data.recipes}
          today={today}
          onOpen={(item) => onOpen({ kind: 'recipe', item })}
        />
      )}
      {selecting && (
        <div className="shopping-selection">
          <button
            className="library-cancel"
            type="button"
            disabled={!selectedRecipes.length}
            onClick={() => {
              if (window.confirm('清空已选的 ' + selectedRecipes.length + ' 道菜？'))
                setSelectedIds([]);
            }}
            aria-label="清空已选菜品"
          >
            已选 {selectedRecipes.length} 道菜 {selectedRecipes.length > 0 && <X size={15} />}
          </button>
          <Button
            disabled={!selectedRecipes.length || !shopping.list}
            onClick={() =>
              shopping.generate(selectedRecipes, () => {
                setSelecting(false);
                setSelectedIds([]);
              })
            }
          >
            {shopping.list?.items.length ? '追加到采购清单' : '生成采购清单'}
          </Button>
        </div>
      )}
      {shopping.open && shopping.list && kind === 'recipe' && (
        <ShoppingListDrawer
          onPick={
            records.length
              ? () => {
                  shopping.setOpen(false);
                  setSelectedIds(selectedRecipes.map((recipe) => recipe.id));
                  setSelecting(true);
                }
              : undefined
          }
          selectionCount={selectedRecipes.length}
          recipes={data.recipes}
          list={shopping.list}
          notice={shopping.notice}
          onRecipe={(id) => {
            const item = data.recipes.find((r) => r.id === id);
            if (!item) {
              errorToast('这道菜已不在菜谱库中');
              return;
            }
            shopping.visitRecipe();
            onOpen({ kind: 'recipe', item });
          }}
          onChange={shopping.save}
          onClose={() => shopping.setOpen(false)}
        />
      )}
      <Drawer
        opened={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="筛选与排序"
        position="bottom"
        radius="lg"
        size="min(82dvh, 620px)"
        closeButtonProps={{ size: 44, 'aria-label': '关闭筛选与排序' }}
      >
        <div className="library-filter-panel">
          {byRecent ? (
            <span>按本机查看顺序显示最近 10 份资料</span>
          ) : byExpiry ? (
            <span>即将到期的资料按到期日从近到远排列</span>
          ) : (
            <Radio.Group label="排序" value={sort} onChange={(value) => setSort(value as Sort)}>
              <div className="library-sort-options">
                <Radio
                  value="recent"
                  label={
                    kind === 'document'
                      ? '置顶优先，最近添加在前'
                      : kind === 'note'
                        ? '按随记日期'
                        : '最近添加'
                  }
                />
                <Radio value="name" label="按名称排列" />
              </div>
            </Radio.Group>
          )}
          {type === 'all' ? (
            <p>选择菜谱、资料或随记后，可以按分类、到期状态或心情进一步筛选。</p>
          ) : (
            <>
              <TextInput
                label="筛选"
                placeholder="查找分类、标签或状态"
                value={filterQuery}
                onChange={(event) => setFilterQuery(event.currentTarget.value)}
                leftSection={<Search size={16} />}
              />
              <p>可以叠加不同条件，再点一次取消。选「全部记录」清除条件。</p>
              <div className="filter-option-list">
                {matchingOptions.map((option) => (
                  <button
                    type="button"
                    key={option.value}
                    aria-pressed={selected(option.value)}
                    onClick={() => {
                      setFilter(option.value);
                      setFilterOpen(false);
                    }}
                  >
                    {option.label}
                    {selected(option.value) && <Check size={17} aria-hidden="true" />}
                  </button>
                ))}
                {!matchingOptions.length && <p>没有匹配的筛选条件</p>}
              </div>
            </>
          )}
        </div>
      </Drawer>
    </div>
  );
}
