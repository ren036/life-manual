import { ActionIcon, Button, Drawer, Menu, Radio, TextInput } from '@mantine/core';
import {
  ArrowDownWideNarrow,
  Check,
  ChevronDown,
  Ellipsis,
  Plus,
  Search,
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
import { ShoppingListDrawer } from '../components/ShoppingListDrawer';
import { daysFromDate } from '../dueDates';
import { usePageState } from '../hooks/usePageState';
import { kindLabels, libraryKey, libraryRecords, recordText, type LibraryRecord } from '../library';
import type { AppData } from '../types';

const collections = {
  all: {
    title: '全部记录',
    search: '搜索菜谱、资料和随记',
    empty: '暂无记录',
  },
  recipe: {
    title: '菜谱',
    search: '搜索菜名、食材',
    empty: '暂无菜谱',
    add: '记菜谱',
  },
  document: {
    title: '资料',
    search: '搜索资料',
    empty: '暂无资料',
    add: '存资料',
  },
  note: {
    title: '随记',
    search: '搜索随记',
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
  if (kind === 'all' || kind === 'document') {
    options.set('saved', kind === 'all' ? '重要与收藏' : '重要资料');
    options.set('expiring', '30 天内到期与已过期');
  }
  const categories = new Map<string, string>();
  const tags = new Map<string, string>();
  for (const record of records) {
    if (record.kind === 'note') {
      categories.set('mood:' + record.item.mood, '心情 · ' + record.item.mood);
    } else {
      categories.set('category:' + record.item.category, record.item.category);
      for (const tag of record.item.tags || []) tags.set('tag:' + tag, '#' + tag);
    }
  }
  return [...options, ...categories, ...tags].map(([value, label]) => ({ value, label }));
}

function matchesFilter(record: LibraryRecord, filter: string) {
  switch (filter) {
    case 'all':
      return true;
    case 'saved':
      return record.kind === 'document'
        ? record.item.important
        : record.kind === 'recipe' && record.item.favorite;
    case 'expiring':
      return (
        record.kind === 'document' &&
        record.item.expiryDate &&
        (daysFromDate(record.item.expiryDate) ?? 31) <= 30
      );
    case 'special:favorite':
      return record.kind === 'recipe' && record.item.favorite;
    case 'special:cooked':
      return record.kind === 'recipe' && !!record.item.cookingRecords?.length;
    case 'special:uncooked':
      return record.kind === 'recipe' && !record.item.cookingRecords?.length;
    default:
      if (filter.startsWith('mood:'))
        return record.kind === 'note' && record.item.mood === filter.slice(5);
      if (filter.startsWith('category:'))
        return record.kind !== 'note' && record.item.category === filter.slice(9);
      return record.kind !== 'note' && record.item.tags?.includes(filter.slice(4));
  }
}

interface Props {
  data: Pick<AppData, 'recipes' | 'documents' | 'notes'>;
  onOpen: (record: LibraryRecord) => void;
  onAdd: (kind: Kind) => void;
}

export function RecordsPage({ data, onOpen, onAdd }: Props) {
  const [params] = useSearchParams();
  const { key: locationKey } = useLocation();
  const requested = params.get('type');
  const kind =
    requested === 'recipe' || requested === 'document' || requested === 'note' ? requested : 'all';
  const collection = collections[kind];
  const [queries, setQueries] = usePageState<Partial<Record<Kind, string>>>('library:queries', {});
  const [sort, setSavedSort] = usePageState<Sort>('library:sort', 'recent');
  const [filters, setFilters] = usePageState<Partial<Record<Kind, string>>>('library:filters', {});
  const [recipeFilter, setRecipeFilter] = usePageState('recipes:filter', 'all');
  const [limits, setLimits] = usePageState<Partial<Record<Kind, number>>>('library:limits', {});
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null);
  const [shoppingOpen, setShoppingOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const searchRequested = params.has('search');
  useEffect(() => {
    if (searchRequested) input.current?.focus();
  }, [locationKey, searchRequested]);

  useEffect(() => {
    setSelectedIds(null);
    setShoppingOpen(false);
    setFilterOpen(false);
  }, [kind]);

  const query = queries[kind] ?? '';
  const filter = kind === 'recipe' ? recipeFilter : filters[kind] || 'all';
  const limit = limits[kind] ?? 40;
  const selecting = kind === 'recipe' && selectedIds !== null;
  const narrowed = !!query.trim() || filter !== 'all';
  const setLimit = (value: number) => setLimits((current) => ({ ...current, [kind]: value }));

  function setQuery(value: string) {
    setQueries((current) => ({ ...current, [kind]: value }));
    setLimit(40);
  }

  function setSort(value: Sort) {
    setSavedSort(value);
    setLimits({});
  }

  function setFilter(value: string) {
    if (kind === 'recipe') setRecipeFilter(value);
    else setFilters((current) => ({ ...current, [kind]: value }));
    setLimit(40);
  }

  function chooseRecord(record: LibraryRecord) {
    if (!selecting) {
      onOpen(record);
      return;
    }
    const { id } = record.item;
    setSelectedIds((ids) => {
      if (!ids) return ids;
      return ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id];
    });
  }

  const records = useMemo(
    () => libraryRecords(data).filter((record) => kind === 'all' || record.kind === kind),
    [data.recipes, data.documents, data.notes, kind],
  );
  const options = filterOptions(kind, records);
  const activeFilter = options.find((option) => option.value === filter)?.label || '已筛选';
  const quickOptions = options
    .filter(
      (option) =>
        ['all', 'saved', 'expiring'].includes(option.value) ||
        option.value.startsWith('special:') ||
        option.value.startsWith('mood:'),
    )
    .map((option) => ({
      ...option,
      label: option.value === 'expiring' ? '到期' : option.label.replace(/^心情 · /, ''),
    }));
  const matchingOptions = options.filter((option) =>
    option.label.toLowerCase().includes(filterQuery.trim().toLowerCase()),
  );
  const search = query.trim().toLowerCase();
  const shown = records
    .filter(
      (record) =>
        matchesFilter(record, filter) &&
        (!search || recordText(record).toLowerCase().includes(search)),
    )
    .sort((a, b) =>
      sort === 'name'
        ? a.item.title.localeCompare(b.item.title, 'zh-CN')
        : b.item.createdAt - a.item.createdAt,
    );
  const selectedRecipes = selecting
    ? data.recipes.filter((recipe) => selectedIds.includes(recipe.id))
    : [];

  return (
    <div className="records-page">
      <PageHeading
        title={selecting ? '选菜买菜' : collection.title}
        count={selecting ? undefined : shown.length}
        action={
          selecting ? (
            <button type="button" className="library-cancel" onClick={() => setSelectedIds(null)}>
              取消
            </button>
          ) : (
            'add' in collection && (
              <div className="library-heading-actions">
                {kind === 'recipe' && records.length > 0 && !selecting && (
                  <Menu position="bottom-end" withinPortal>
                    <Menu.Target>
                      <button
                        type="button"
                        className="library-icon-button"
                        aria-label="更多菜谱操作"
                        title="更多"
                      >
                        <Ellipsis size={21} aria-hidden="true" />
                      </button>
                    </Menu.Target>
                    <Menu.Dropdown>
                      <Menu.Item
                        leftSection={<ShoppingCart size={16} />}
                        onClick={() => setSelectedIds([])}
                      >
                        选菜买菜
                      </Menu.Item>
                    </Menu.Dropdown>
                  </Menu>
                )}
                <Button
                  className="library-add"
                  size="sm"
                  leftSection={<Plus size={17} aria-hidden="true" />}
                  onClick={() => onAdd(kind)}
                >
                  {collection.add}
                </Button>
              </div>
            )
          )
        }
      />
      <div className="library-browser">
        <div className="library-controls">
          <TextInput
            className="library-search"
            ref={input}
            aria-label={kind === 'all' ? collection.search : '搜索' + kindLabels[kind]}
            placeholder={collection.search}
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
            aria-label={filter === 'all' ? '筛选与排序' : '筛选与排序：' + activeFilter}
            aria-haspopup="dialog"
            data-active={filter !== 'all' || sort !== 'recent' || undefined}
            title="筛选与排序"
            onClick={() => {
              setFilterQuery('');
              setFilterOpen(true);
            }}
          >
            <SlidersHorizontal size={18} aria-hidden="true" />
            <span>筛选</span>
          </button>
        </div>
        <div className="library-viewbar">
          <div className="library-tabs" role="group" aria-label="快捷筛选">
            {quickOptions.map((option) => (
              <button
                type="button"
                key={option.value}
                aria-pressed={filter === option.value}
                onClick={() => setFilter(option.value)}
              >
                {option.value === 'all' ? '全部' : option.label}
              </button>
            ))}
          </div>
          <Menu position="bottom-end" withinPortal>
            <Menu.Target>
              <button
                type="button"
                className="library-sort-button"
                aria-label={`更改排序方式：${sort === 'recent' ? '最近添加' : '按名称'}`}
              >
                <ArrowDownWideNarrow className="library-sort-icon" size={18} />
                <span>{sort === 'recent' ? '最近添加' : '按名称'}</span>
                <ChevronDown className="library-sort-chevron" size={14} />
              </button>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item
                onClick={() => setSort('recent')}
                rightSection={sort === 'recent' ? <Check size={14} /> : null}
              >
                最近添加
              </Menu.Item>
              <Menu.Item
                onClick={() => setSort('name')}
                rightSection={sort === 'name' ? <Check size={14} /> : null}
              >
                按名称排列
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </div>
        {filter !== 'all' && !quickOptions.some((option) => option.value === filter) && (
          <div className="library-active-filter">
            <button
              type="button"
              onClick={() => setFilter('all')}
              aria-label={'清除筛选：' + activeFilter}
            >
              <span>{activeFilter}</span>
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}
        <div className="library-announcement" role="status">
          <span>
            {narrowed
              ? `找到 ${shown.length} 条记录`
              : `共 ${records.length} ${kind === 'recipe' ? '道菜谱' : kind === 'note' ? '篇随记' : kind === 'document' ? '份资料' : '条记录'}`}
          </span>
        </div>
        {shown.length > 0 ? (
          kind === 'recipe' ? (
            <div className="recipe-list">
              {shown
                .slice(0, limit)
                .map((record) =>
                  record.kind === 'recipe' ? (
                    <RecipeCard
                      key={record.item.id}
                      recipe={record.item}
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
                  onOpen={onOpen}
                  showKind={kind === 'all'}
                />
              ))}
            </div>
          )
        ) : (
          <div className="empty-library collection-empty">
            {narrowed ? (
              <Search size={40} strokeWidth={1.2} aria-hidden="true" />
            ) : (
              <LibraryIllustration kind={kind} />
            )}
            <h2>{narrowed ? '没有匹配的记录' : collection.empty}</h2>
            {narrowed ? (
              <Button
                variant="subtle"
                onClick={() => {
                  setQuery('');
                  setFilter('all');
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
            ) : (
              <Button leftSection={<Plus size={17} />} onClick={() => onAdd(kind)}>
                {'add' in collection ? collection.add : ''}
              </Button>
            )}
          </div>
        )}
        {shown.length > limit && (
          <Button variant="subtle" fullWidth onClick={() => setLimit(limit + 40)}>
            再显示 40 条
          </Button>
        )}
      </div>
      {selecting && (
        <div className="shopping-selection">
          <span role="status">已选 {selectedRecipes.length} 道菜</span>
          <Button disabled={!selectedRecipes.length} onClick={() => setShoppingOpen(true)}>
            生成采购清单
          </Button>
        </div>
      )}
      {selecting && (
        <ShoppingListDrawer
          opened={shoppingOpen}
          recipes={selectedRecipes}
          onClose={() => setShoppingOpen(false)}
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
          <Radio.Group label="排序" value={sort} onChange={(value) => setSort(value as Sort)}>
            <div className="library-sort-options">
              <Radio value="recent" label="最近添加" />
              <Radio value="name" label="按名称排列" />
            </div>
          </Radio.Group>
          <TextInput
            label="筛选"
            placeholder="查找分类、标签或状态"
            value={filterQuery}
            onChange={(event) => setFilterQuery(event.currentTarget.value)}
            leftSection={<Search size={16} />}
          />
          <div className="filter-option-list">
            {matchingOptions.map((option) => (
              <button
                type="button"
                key={option.value}
                aria-pressed={filter === option.value}
                onClick={() => {
                  setFilter(option.value);
                  setFilterOpen(false);
                }}
              >
                {option.label}
                {filter === option.value && <Check size={17} aria-hidden="true" />}
              </button>
            ))}
            {!matchingOptions.length && <p>没有匹配的筛选条件</p>}
          </div>
        </div>
      </Drawer>
    </div>
  );
}
