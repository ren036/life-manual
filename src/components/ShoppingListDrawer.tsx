import { Button, Drawer, Group, Paper, Stack, Text } from '@mantine/core';
import { Clipboard } from 'lucide-react';
import { useEffect, useState } from 'react';
import { buildShoppingList, shoppingAmountLabel, shoppingListText } from '../shoppingList';
import type { Recipe } from '../types';

export function ShoppingListDrawer({
  opened,
  recipes,
  onClose,
}: {
  opened: boolean;
  recipes: Recipe[];
  onClose: () => void;
}) {
  const shoppingItems = opened ? buildShoppingList(recipes) : [];
  const [copyLabel, setCopyLabel] = useState('复制清单');

  useEffect(() => {
    if (!opened) {
      setCopyLabel('复制清单');
      return;
    }
    if (copyLabel === '已复制') {
      const timeout = window.setTimeout(() => setCopyLabel('复制清单'), 1600);
      return () => window.clearTimeout(timeout);
    }
  }, [opened, copyLabel]);

  async function copyShoppingList() {
    try {
      await navigator.clipboard.writeText(shoppingListText(recipes, shoppingItems));
      setCopyLabel('已复制');
    } catch {
      setCopyLabel('复制失败');
    }
  }

  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      position="bottom"
      size="min(82dvh, 680px)"
      radius="lg"
      title="采购清单"
      closeButtonProps={{ 'aria-label': '关闭采购清单' }}
    >
      <Stack gap="md" pb="calc(16px + env(safe-area-inset-bottom))">
        <Text size="sm" c="dimmed">
          {recipes.map((recipe) => recipe.title).join('、')}
        </Text>
        {shoppingItems.length ? (
          <Stack gap="xs">
            {shoppingItems.map((item) => (
              <Paper key={item.name} withBorder radius="md" p="sm">
                <Group justify="space-between" align="flex-start" wrap="nowrap">
                  <Stack gap={2}>
                    <Text fw={650}>{item.name}</Text>
                    <Text size="xs" c="dimmed">
                      用于 {item.recipes.join('、')}
                    </Text>
                  </Stack>
                  <Text size="sm" ta="right">
                    {shoppingAmountLabel(item)}
                  </Text>
                </Group>
              </Paper>
            ))}
          </Stack>
        ) : (
          <Text c="dimmed">所选菜谱还没有填写食材。</Text>
        )}
        <Button
          fullWidth
          size="md"
          variant="light"
          leftSection={<Clipboard size={17} />}
          disabled={!shoppingItems.length}
          onClick={() => void copyShoppingList()}
        >
          {copyLabel}
        </Button>
      </Stack>
    </Drawer>
  );
}
