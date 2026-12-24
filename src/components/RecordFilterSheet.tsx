import { Button, Group, Input, Radio, SegmentedControl, Text, TextInput } from '@mantine/core';
import { Check, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EditorFrame } from './EditorSheet';
import {
  filterLabel,
  filterOptions,
  matchesSelection,
  searchScopes,
  toggleFilter,
  type Sort,
  type Kind,
} from '../filters';
import { libraryRecords, recordText, searchTerms, kindLabels } from '../library';

interface Props {
  data: Parameters<typeof libraryRecords>[0];
  kind: Kind;
  initialScope: Kind;
  initialSort: Sort;
  filters: Partial<Record<string, string[]>>;
  query: string;
  recent: string[];
  today: string;
  onClose: () => void;
  onApply: (scope: Kind, values: string[], sort: Sort) => void;
}

export function RecordFilterSheet({
  data,
  kind,
  initialScope,
  initialSort,
  filters,
  query,
  recent,
  today,
  onClose,
  onApply,
}: Props) {
  // The list and its scroll position stay untouched until the user applies the preview.
  const [scope, setScope] = useState(initialScope);
  const [sort, setSort] = useState(initialSort);
  const [draft, setDraft] = useState(filters);
  const [search, setSearch] = useState('');
  const global = kind === 'all';
  const key = global ? 'search:' + scope : kind;
  const selected = draft[key] ?? [];
  const toggle = (value: string) => setDraft({ ...draft, [key]: toggleFilter(selected, value) });
  const records = useMemo(
    () => libraryRecords(data).filter((record) => scope === 'all' || record.kind === scope),
    [data, scope],
  );
  const options = useMemo(() => filterOptions(scope, records), [scope, records]);
  const terms = searchTerms(query);
  const candidates = useMemo(
    () =>
      records.filter((record) => {
        if (!terms.length) return true;
        const text = recordText(record).toLowerCase();
        return terms.every((t) => text.includes(t));
      }),
    [records, query],
  );
  const count = candidates.filter((record) =>
    matchesSelection(record, kind, selected, query, today, recent),
  ).length;
  const byRecent = selected.includes('recent-docs');
  const byExpiry = selected.includes('week') || selected.includes('expiring');
  const matching = options.filter(
    (o) => o.value !== 'all' && o.label.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <EditorFrame
      title="筛选与排序"
      locked={false}
      closeLabel="关闭筛选与排序"
      onClose={onClose}
      height="min(82dvh, 660px)"
    >
      <div className="editor-sheet__scroll">
        <div className="library-filter-panel">
          {global && (
            <SegmentedControl
              aria-label="记录类型"
              fullWidth
              mb="md"
              value={scope}
              onChange={(value) => {
                setScope(value as Kind);
                setSearch('');
              }}
              data={searchScopes.map((value) => ({
                value,
                label: value === 'all' ? '全部' : kindLabels[value],
              }))}
            />
          )}
          {byRecent || byExpiry ? (
            <Text size="sm" mb="md">
              {byRecent ? '按最近查看顺序排列' : '按到期日从近到远排列'}
            </Text>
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
          {scope === 'all' ? (
            <Text c="dimmed" size="sm">
              选择上方的记录类型后，可按分类、标签或状态筛选。
            </Text>
          ) : (
            <>
              <TextInput
                label="筛选条件"
                placeholder="查找分类、标签或状态"
                value={search}
                onChange={(e) => setSearch(e.currentTarget.value)}
                leftSection={<Search size={16} />}
                rightSection={
                  search ? (
                    <Input.ClearButton aria-label="清除条件搜索" onClick={() => setSearch('')} />
                  ) : null
                }
              />
              {!!selected.length && (
                <Group gap="xs" mt="sm" className="library-active-filter" aria-label="已选条件">
                  {selected.map((value) => (
                    <button
                      type="button"
                      key={value}
                      onClick={() => toggle(value)}
                      aria-label={'移除条件：' + filterLabel(value, options)}
                    >
                      <span>{filterLabel(value, options)}</span>
                      <X size={14} />
                    </button>
                  ))}
                </Group>
              )}
              <div className="filter-option-list">
                {matching.map(({ label, value }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={selected.includes(value)}
                    onClick={() => toggle(value)}
                  >
                    <span>{label}</span>
                    {selected.includes(value) && <Check size={17} aria-hidden />}
                  </button>
                ))}
                {!matching.length && (
                  <Text c="dimmed" size="sm">
                    没有匹配的筛选条件
                  </Text>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="editor-sheet__footer">
        <Group wrap="nowrap" className="library-filter-panel">
          <Button
            variant="light"
            miw={84}
            mih={44}
            onClick={() => {
              toggle('all');
              setSort('recent');
              setSearch('');
            }}
          >
            重置
          </Button>
          <Button flex={1} mih={44} onClick={() => onApply(scope, selected, sort)}>
            <span aria-live="polite">查看 {count} 条记录</span>
          </Button>
        </Group>
      </div>
    </EditorFrame>
  );
}
