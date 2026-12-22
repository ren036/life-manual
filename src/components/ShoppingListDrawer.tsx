import type { Recipe } from '../types';
import { errorToast } from '../toast';
import { Drawer } from './BackLayers';
import { ActionIcon, Button, Checkbox, Group, Stack, Text, TextInput } from '@mantine/core';
import { modals } from '@mantine/modals';
import { Clipboard, Plus, Trash2 } from 'lucide-react';
import { useState, useEffect } from 'react';
import {
  clearPurchased,
  keepRows,
  changedIngredients,
  refreshIngredients,
  createGroceryList,
  shoppingListText,
  type GroceryList,
} from '../shoppingList';
export function ShoppingListDrawer({
  selectionCount,
  onPick,
  list,
  recipes,
  notice,
  onRecipe,
  onChange,
  onClose,
}: {
  selectionCount?: number;
  onPick?: () => void;
  list: GroceryList;
  recipes: Recipe[];
  notice?: string;
  onRecipe?: (id: string) => void;
  onChange: (list: GroceryList) => void;
  onClose: () => void;
}) {
  const [copyLabel, setCopyLabel] = useState('复制清单');
  const [extra, setExtra] = useState('');
  useEffect(() => {
    if (copyLabel === '复制清单') return;
    const timer = window.setTimeout(() => setCopyLabel('复制清单'), 1800);
    return () => window.clearTimeout(timer);
  }, [copyLabel]);
  const remaining = list.items.filter((item) => !item.checked).length;
  async function copy() {
    try {
      await navigator.clipboard.writeText(shoppingListText(list));
      setCopyLabel('已复制');
    } catch {
      setCopyLabel('复制失败');
    }
  }
  function updateRecipe(recipe: Recipe) {
    try {
      const next = refreshIngredients(list, recipe);
      modals.openConfirmModal({
        title: '更新「' + recipe.title + '」的食材？',
        centered: true,
        children: (
          <Stack gap="sm">
            <Text size="sm">
              按最新菜谱重算待买食材，已购和手动项保持原样。曾手动删除的食材可能重新出现。
            </Text>
            <Text size="sm" fw={600}>
              更新后的清单
            </Text>
            <Text
              size="sm"
              style={{ whiteSpace: 'pre-wrap', maxHeight: '38dvh', overflowY: 'auto' }}
            >
              {shoppingListText(next)}
            </Text>
          </Stack>
        ),
        labels: { confirm: '确认更新', cancel: '取消' },
        onConfirm: () => onChange(next),
      });
    } catch (e) {
      errorToast(e instanceof Error ? e.message : '更新失败');
    }
  }
  function clear() {
    modals.openConfirmModal({
      title: '清空当前采购清单？',
      centered: true,
      labels: { confirm: '清空', cancel: '取消' },
      confirmProps: { color: 'red' },
      onConfirm: () => onChange(createGroceryList([])),
    });
  }

  return (
    <Drawer
      opened
      onClose={onClose}
      position="bottom"
      size="min(85dvh,720px)"
      radius="lg"
      title="采购清单"
      closeButtonProps={{ 'aria-label': '关闭采购清单' }}
    >
      <Stack maw={600} mx="auto" pb="calc(16px + env(safe-area-inset-bottom))" gap="md">
        {onPick && (
          <Button variant="light" onClick={onPick}>
            {selectionCount ? '继续选菜 · 已选 ' + selectionCount + ' 道' : '选菜买菜'}
          </Button>
        )}
        {notice && (
          <Text size="sm" c="pine" role="status">
            {notice}
          </Text>
        )}
        {!!list.titles.length && (
          <Group gap={6}>
            {list.titles.map((title, i) => {
              const id = list.recipeIds?.[i];
              return id && onRecipe ? (
                <Button
                  key={i}
                  variant="light"
                  size="compact-sm"
                  mih={36}
                  maw="100%"
                  title={title}
                  aria-label={'查看菜谱：' + title}
                  onClick={() => onRecipe(id)}
                >
                  <Text component="span" size="sm" truncate>
                    {title}
                  </Text>
                </Button>
              ) : (
                <Text key={i} size="sm" c="dimmed">
                  {title}
                </Text>
              );
            })}
          </Group>
        )}
        {recipes
          .filter((r) => changedIngredients(list, r))
          .map((recipe) => (
            <Button variant="light" key={recipe.id} onClick={() => updateRecipe(recipe)}>
              按最新菜谱更新 · {recipe.title}
            </Button>
          ))}
        {list.missing.length > 0 && (
          <Text size="sm" role="status" fw={500}>
            未填写食材：{list.missing.join('、')}。可手动补充。
          </Text>
        )}
        <Group
          gap="xs"
          wrap="nowrap"
          component="form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!extra.trim()) return;
            onChange({
              ...list,
              items: [
                ...list.items,
                { name: extra.trim(), amount: '', sources: [], checked: false },
              ],
            });
            setExtra('');
          }}
        >
          <TextInput
            flex={1}
            miw={0}
            aria-label="补充采购项"
            placeholder="手动补充，例如小葱 1 把"
            value={extra}
            onChange={(e) => setExtra(e.currentTarget.value)}
          />
          <Button type="submit" disabled={!extra.trim()} leftSection={<Plus size={16} />}>
            添加
          </Button>
        </Group>
        <Group justify="space-between" gap="xs">
          <Text size="sm" role="status">
            还需购买 {remaining} / {list.items.length} 项
          </Text>
          <Group gap={4}>
            <Button
              size="compact-sm"
              mih={40}
              variant="subtle"
              disabled={!list.items.length}
              leftSection={<Clipboard size={15} />}
              onClick={() => void copy()}
            >
              {copyLabel}
            </Button>
            <Button
              size="compact-sm"
              mih={40}
              variant="subtle"
              color="gray"
              disabled={!list.items.length && !list.titles.length}
              onClick={clear}
            >
              清空
            </Button>
          </Group>
        </Group>
        {remaining < list.items.length && (
          <Button
            variant="subtle"
            color="gray"
            size="sm"
            onClick={() => onChange(clearPurchased(list))}
          >
            清除已购买（{list.items.length - remaining}）
          </Button>
        )}
        <Stack gap={0}>
          {list.items.map((item, i) => (
            <Group key={i} wrap="nowrap" gap="xs" className="grocery-row">
              <Checkbox
                flex={1}
                miw={0}
                label={
                  <Text
                    component="span"
                    td={item.checked ? 'line-through' : undefined}
                    c={item.checked ? 'dimmed' : undefined}
                  >
                    {item.name}
                  </Text>
                }
                description={item.sources.length ? '用于 ' + item.sources.join('、') : undefined}
                checked={item.checked}
                onChange={() =>
                  onChange({
                    ...list,
                    items: list.items.map((entry, index) =>
                      index === i ? { ...entry, checked: !entry.checked } : entry,
                    ),
                  })
                }
              />
              {item.amount && (
                <Text size="sm" c={item.checked ? 'dimmed' : undefined} maw="40%" ta="right">
                  {item.amount}
                </Text>
              )}
              <ActionIcon
                aria-label={'删除采购项 ' + item.name}
                size={42}
                variant="subtle"
                color="gray"
                onClick={() =>
                  onChange(
                    keepRows(
                      list,
                      list.items.filter((_, index) => index !== i),
                    ),
                  )
                }
              >
                <Trash2 size={16} />
              </ActionIcon>
            </Group>
          ))}
        </Stack>
      </Stack>
    </Drawer>
  );
}
