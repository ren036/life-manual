import { Drawer } from './BackLayers';
import { EditConflict } from '../storage/revisions';
import {
  Button,
  Group,
  MultiSelect,
  Paper,
  SegmentedControl,
  Select,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { useEffect, useMemo, useState } from 'react';
import { categoryOptions, parseTags, planOrganization, tagLimit } from '../categories';
import type { AddMode, AppData } from '../types';

const modeLabels: Record<AddMode, string> = {
  recipes: '菜谱',
  documents: '资料',
};

export function OrganizeSheet({
  open,
  data,
  onClose,
  onApply,
}: {
  open: boolean;
  data: Pick<AppData, AddMode>;
  onClose: () => void;
  onApply: (mode: AddMode, ids: string[], category?: string, tags?: string[]) => Promise<void>;
}) {
  const [mode, setMode] = useState<AddMode>('recipes');
  const [selected, setSelected] = useState<string[]>([]);
  const [category, setCategory] = useState<string | null>(null);
  const [tags, setTags] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const records = data[mode];
  const itemOptions = records.map((item) => ({ value: item.id, label: item.title }));
  const categories = useMemo(
    () => [...new Set([...categoryOptions(mode), ...records.map((item) => item.category)])],
    [mode, records],
  );

  const [dropdown, setDropdown] = useState<'items' | 'category'>();
  const tagsToAdd = parseTags(tags);
  const ids = new Set(selected);
  const candidates = records.filter((item) => ids.has(item.id));
  const skipped =
    selected.length - planOrganization(candidates, category || undefined, tagsToAdd).length;
  const dirty = !!(selected.length || tags.trim() || category);
  function close() {
    if (saving) return;
    if (dropdown) {
      setDropdown(undefined);
      return;
    }
    if (!dirty || window.confirm('放弃本次批量整理的选择和输入？')) onClose();
  }
  useEffect(() => {
    if (!open) return;
    setDropdown(undefined);
    setSelected([]);
    setCategory(null);
    setTags('');
    setError('');
  }, [open]);

  function changeMode(value: string) {
    if (dirty && !window.confirm('切换类型会清除本次选择和输入，继续吗？')) return;
    setMode(value as AddMode);
    setSelected([]);
    setCategory(null);
    setTags('');
    setError('');
  }

  async function apply() {
    const parsedTags = parseTags(tags);
    if (!selected.length || (!category && !parsedTags.length)) return;
    setSaving(true);
    setError('');
    try {
      await onApply(mode, selected, category || undefined, parsedTags);
      setSelected([]);
      setCategory(null);
      setTags('');
    } catch (error) {
      setError(
        error instanceof EditConflict
          ? '所选记录已更新，请核对后再整理。'
          : '批量整理失败，请检查设备存储空间后重试。',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      opened={open}
      onClose={close}
      closeOnEscape={!dropdown && !saving}
      closeOnClickOutside={!dropdown && !saving}
      closeButtonProps={{ disabled: saving, 'aria-label': '关闭批量整理' }}
      title="批量整理"
      position="bottom"
      size="min(88vh, 680px)"
      radius="xl"
      overlayProps={{ backgroundOpacity: 0.42, blur: 3 }}
    >
      <Stack gap="md">
        <Text c="dimmed" size="sm">
          可统一修改分类或追加标签。留空的项目保持原样。
        </Text>
        <SegmentedControl
          fullWidth
          value={mode}
          onChange={changeMode}
          data={Object.entries(modeLabels).map(([value, label]) => ({ value, label }))}
        />
        <Paper withBorder radius="lg" p="md">
          <Stack gap="md">
            <MultiSelect
              dropdownOpened={dropdown === 'items'}
              onDropdownOpen={() => setDropdown('items')}
              onDropdownClose={() =>
                setDropdown((current) => (current === 'items' ? undefined : current))
              }
              label={`选择${modeLabels[mode]}`}
              placeholder={records.length ? '可搜索并多选' : `还没有${modeLabels[mode]}`}
              value={selected}
              onChange={setSelected}
              data={itemOptions}
              searchable
              clearable
              disabled={!records.length}
            />
            {!!records.length && (
              <Group gap="xs">
                <Button
                  type="button"
                  variant="subtle"
                  size="compact-xs"
                  onClick={() => setSelected(records.map((item) => item.id))}
                >
                  全选
                </Button>
                {!!selected.length && (
                  <Text c="dimmed" size="xs">
                    已选择 {selected.length} 项
                  </Text>
                )}
              </Group>
            )}
            <Select
              dropdownOpened={dropdown === 'category'}
              onDropdownOpen={() => setDropdown('category')}
              onDropdownClose={() =>
                setDropdown((current) => (current === 'category' ? undefined : current))
              }
              label="统一分类（可选）"
              placeholder="保持原分类"
              value={category}
              onChange={setCategory}
              data={categories}
              searchable
              clearable
            />
            <TextInput
              label="追加标签（可选）"
              placeholder="例如：家庭、常用"
              value={tags}
              onChange={(event) => setTags(event.currentTarget.value)}
            />
          </Stack>
        </Paper>
        {(tagsToAdd.length > 0 || (category && skipped > 0)) && (
          <Text c={skipped ? 'orange' : 'dimmed'} size="sm" role="status">
            每项最多 {tagLimit} 个标签。{skipped ? '超限或无变化的 ' + skipped + ' 项将跳过。' : ''}
          </Text>
        )}
        {error && (
          <Text c="red" size="sm" role="alert">
            {error}
          </Text>
        )}
        <Button
          fullWidth
          size="md"
          loading={saving}
          disabled={
            !selected.length || skipped === selected.length || (!category && !tagsToAdd.length)
          }
          onClick={() => void apply()}
        >
          {selected.length
            ? '整理 ' + (selected.length - skipped) + ' 项内容'
            : '请选择要整理的内容'}
        </Button>
      </Stack>
    </Drawer>
  );
}
