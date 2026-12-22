import { Drawer } from './BackLayers';
import { Button, Checkbox, Group, Stack, Text } from '@mantine/core';
import { Shuffle } from 'lucide-react';
import { useState } from 'react';
import { pickRecipe, type PickOptions } from '../recipes';
import { RecipeCard } from './RecipeCard';
import type { Recipe } from '../types';

const defaults: PickOptions = { favorites: false, preferNew: true, skipRecent: false };
export function RecipePicker({
  recipes: all,
  filtered,
  onOpen,
  onClose,
}: {
  recipes: Recipe[];
  filtered?: Recipe[];
  onOpen: (recipe: Recipe) => void;
  onClose: () => void;
}) {
  const [useFilter, setUseFilter] = useState(!!filtered);
  const recipes = useFilter && filtered ? filtered : all;
  const [options, setOptions] = useState(defaults);
  const [choice, setChoice] = useState(() => pickRecipe(recipes, defaults));
  const [onlyOne, setOnlyOne] = useState(false);
  function change(key: keyof PickOptions, checked: boolean) {
    const next = { ...options, [key]: checked };
    setOnlyOne(false);
    setOptions(next);
    setChoice(pickRecipe(recipes, next));
  }
  return (
    <Drawer
      opened
      onClose={onClose}
      position="bottom"
      radius="lg"
      size="min(82dvh, 525px)"
      title="今天吃什么"
      closeButtonProps={{ 'aria-label': '关闭推荐' }}
    >
      <Stack maw={460} mx="auto" pb="calc(16px + env(safe-area-inset-bottom))" gap="lg">
        {filtered && (
          <Group justify="space-between" gap="xs">
            <Text size="sm" c="dimmed">
              从{useFilter ? '当前' : '全部'} {recipes.length} 道菜中选
            </Text>
            <Button
              variant="subtle"
              size="compact-sm"
              onClick={() => {
                setUseFilter(!useFilter);
                setOnlyOne(false);
                setChoice(pickRecipe(useFilter ? all : filtered, options));
              }}
            >
              {useFilter ? '查看全部菜谱' : '回到筛选结果'}
            </Button>
          </Group>
        )}
        <Group justify="center" gap="md">
          <Checkbox
            label="只看收藏"
            checked={options.favorites}
            onChange={(e) => change('favorites', e.currentTarget.checked)}
          />
          <Checkbox
            label="优先没做过"
            checked={options.preferNew}
            onChange={(e) => change('preferNew', e.currentTarget.checked)}
          />
          <Checkbox
            label="排除近 7 天做过的"
            checked={options.skipRecent}
            onChange={(e) => change('skipRecent', e.currentTarget.checked)}
          />
        </Group>
        {choice ? (
          <>
            <div className="picked-recipe">
              <RecipeCard recipe={choice} onClick={() => onOpen(choice)} />
            </div>
            <Group grow>
              <Button
                size="md"
                variant="light"
                leftSection={<Shuffle size={16} />}
                onClick={() => {
                  const next = pickRecipe(recipes, options, choice.id);
                  if (next?.id === choice.id) setOnlyOne(true);
                  else setChoice(next);
                }}
              >
                换一道
              </Button>
              <Button size="md" onClick={() => onOpen(choice)}>
                查看菜谱
              </Button>
            </Group>
            {onlyOne && (
              <Text size="sm" c="dimmed" ta="center" role="status">
                符合条件的只有这一道菜
              </Text>
            )}
          </>
        ) : (
          <Stack align="center" py="lg">
            <Text c="dimmed">没有符合条件的菜谱</Text>
            <Button
              variant="light"
              onClick={() => {
                setOptions(defaults);
                setUseFilter(false);
                setOnlyOne(false);
                setChoice(pickRecipe(all, defaults));
              }}
            >
              从全部菜谱中选
            </Button>
          </Stack>
        )}
      </Stack>
    </Drawer>
  );
}
