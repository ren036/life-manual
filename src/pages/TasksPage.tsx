import { PageHeading } from '../components/PageHeading';
import {
  Badge,
  Button,
  Group,
  Input,
  Paper,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { ArrowLeft, Link2, Search } from 'lucide-react';
import { useMemo } from 'react';
import { compareTasksByDueDate, daysFromDate } from '../dueDates';
import { repeatLabel } from '../recurrence';
import { relatedRecordKey } from '../relatedRecords';
import { FilterChips } from '../components/CollectionToolbar';
import { usePageState } from '../hooks/usePageState';
import type { RelatedRecordRef, TaskItem } from '../types';
const priorityColor = { 普通: 'gray', 重要: 'orange', 紧急: 'red' } as const;
export function TasksPage({
  tasks,
  onBack,
  relatedRecordLabels,
  onOpenRelated,
}: {
  tasks: TaskItem[];
  onBack: () => void;
  relatedRecordLabels: Record<string, string>;
  onOpenRelated: (reference: RelatedRecordRef) => void;
}) {
  const [view, setView] = usePageState<'进行中' | '已完成'>('tasks:view', '进行中');
  const [filter, setFilter] = usePageState('tasks:filter', '全部');
  const [query, setQuery] = usePageState('tasks:query', '');
  const pendingCount = tasks.filter((item) => !item.completed).length;
  const shown = useMemo(
    () =>
      tasks
        .filter((item) => item.completed === (view === '已完成'))
        .filter((item) => {
          if (view === '已完成' || filter === '全部') return true;
          if (filter === '紧急') return item.priority === '紧急';
          return true;
        })
        .filter((item) =>
          [item.title, item.notes, item.category, ...(item.tags || [])]
            .join(' ')
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
        )
        .sort(compareTasksByDueDate),
    [tasks, view, filter, query],
  );
  return (
    <Stack className="task-page" gap="md">
      <PageHeading
        title="历史待办"
        action={
          <Button variant="subtle" size="sm" leftSection={<ArrowLeft size={17} />} onClick={onBack}>
            返回设置
          </Button>
        }
      />
      <div className="task-summary">
        <strong>未完成 {pendingCount} 件</strong>
        <span>已完成 {tasks.length - pendingCount} 件</span>
      </div>
      <TextInput
        aria-label="搜索待办"
        placeholder="搜索待办、备注或标签"
        value={query}
        onChange={(event) => setQuery(event.currentTarget.value)}
        leftSection={<Search size={18} />}
        rightSection={
          query ? <Input.ClearButton aria-label="清除搜索" onClick={() => setQuery('')} /> : null
        }
      />
      <SegmentedControl
        fullWidth
        color="blue"
        radius="md"
        size="md"
        value={view}
        onChange={(value) => setView(value as '进行中' | '已完成')}
        data={[
          { value: '进行中', label: '未完成' },
          { value: '已完成', label: '已完成' },
        ]}
      />
      {view === '进行中' && (
        <FilterChips
          value={filter}
          onChange={setFilter}
          options={['全部', '紧急'].map((value) => ({ value, label: value }))}
        />
      )}
      <Text size="xs" c="dimmed" role="status">
        {shown.length} 件{view === '已完成' ? '已完成事项' : '待办'}
      </Text>
      <Stack gap="sm">
        {shown.map((item) => (
          <Paper
            component="article"
            key={item.id}
            bg="var(--app-surface)"
            radius="lg"
            withBorder
            p="sm"
          >
            <Group wrap="nowrap" gap="sm" align="flex-start">
              <Stack gap={6} flex={1} miw={0}>
                <Text fw={700} lh={1.4}>
                  {item.title}
                  {item.skipped ? '（已跳过）' : ''}
                </Text>
                {item.notes && (
                  <Text size="sm" c="dimmed" style={{ whiteSpace: 'pre-wrap' }}>
                    {item.notes}
                  </Text>
                )}
                <Group gap={4}>
                  {item.priority !== '普通' && (
                    <Badge color={priorityColor[item.priority]} variant="light" size="sm">
                      {item.priority}
                    </Badge>
                  )}
                  {item.tags?.slice(0, 3).map((tag) => (
                    <Badge key={tag} size="xs" color="yellow" variant="light">
                      #{tag}
                    </Badge>
                  ))}
                </Group>
                {item.relatedRecord && (
                  <Button
                    variant="subtle"
                    color="gray"
                    size="compact-xs"
                    px={0}
                    maw="100%"
                    w="fit-content"
                    leftSection={<Link2 size={15} />}
                    disabled={!relatedRecordLabels[relatedRecordKey(item.relatedRecord)]}
                    onClick={() => onOpenRelated(item.relatedRecord!)}
                  >
                    {relatedRecordLabels[relatedRecordKey(item.relatedRecord)] || '关联内容已删除'}
                  </Button>
                )}
                <Text size="xs" c="dimmed">
                  {item.category}
                  {item.dueDate && daysFromDate(item.dueDate) !== undefined
                    ? ' · 截止于 ' +
                      new Date(item.dueDate + 'T00:00:00').toLocaleDateString('zh-CN')
                    : ''}
                  {item.repeat ? ' · ' + repeatLabel(item) : ''}
                </Text>
              </Stack>
            </Group>
          </Paper>
        ))}
      </Stack>
      {!shown.length && (
        <Paper bg="var(--app-surface)" radius="lg" p="lg" ta="center" withBorder>
          <Stack align="center" gap="sm">
            <Text c="dimmed">
              {query.trim() || (view === '进行中' && filter !== '全部')
                ? '没有符合当前搜索和筛选的待办。'
                : view === '已完成'
                  ? '还没有已完成的事项。'
                  : '没有未完成的旧待办。'}
            </Text>
            {(query.trim() || (view === '进行中' && filter !== '全部')) && (
              <Button
                variant="light"
                onClick={() => {
                  setQuery('');
                  setFilter('全部');
                }}
              >
                清除搜索和筛选
              </Button>
            )}
          </Stack>
        </Paper>
      )}
    </Stack>
  );
}
