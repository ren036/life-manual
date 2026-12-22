import { Button, Stack, Text, Title } from '@mantine/core';
import { Clock3, Plus, Shuffle, ArrowUpRight, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Recipe, PendingAttachment } from '../types';
import { Drawer } from './BackLayers';
import { errorToast } from '../toast';
import { localDateKey } from '../dueDates';
import { usePageState } from '../hooks/usePageState';
import { dailyIdeas, ideaBatch, batchSize, type SampleDish } from '../recipeIdeas';
import { pickRecipe } from '../recipes';
import { RecipeCoverImage } from './RecipeCard';

const photo = (dish: SampleDish) => '/studio/' + dish.picture + '.webp';
export type SaveIdea = (recipe: Recipe, file: PendingAttachment) => Promise<void>;

interface Props {
  onSave: SaveIdea;
  onOpen: (recipe: Recipe) => void;
  recipes: Recipe[];
  today: string;
}

export function RecipeIdeas({ onSave, onOpen, recipes, today }: Props) {
  const [dish, choose] = useState<SampleDish>();
  const [busy, setBusy] = useState(false);
  const [view, setView] = usePageState('library:inspiration', {
    day: '',
    offset: 0,
    previousId: '',
  });
  const ideas = useMemo(() => dailyIdeas(recipes, today), [recipes, today]);
  const offset = view.day === today ? view.offset : 0;
  const options = ideaBatch(ideas, offset);
  function changeBatch() {
    setView({
      day: today,
      offset: (offset + batchSize) % ideas.length,
      previousId: view.previousId,
    });
  }

  function pick() {
    const choice = pickRecipe(
      recipes,
      { favorites: false, preferNew: false, skipRecent: false },
      view.previousId,
      today,
    );
    if (choice) {
      setView({ day: today, offset, previousId: choice.id });
      onOpen(choice);
    } else {
      const idea = options[Math.floor(Math.random() * options.length)];
      if ('sample' in idea) choose(idea.sample);
    }
  }

  async function save() {
    if (!dish || busy) return;
    setBusy(true);
    try {
      const response = await fetch(photo(dish));
      if (!response.ok) throw Error();
      const blob = await response.blob();
      if (!blob.type.startsWith('image/')) throw Error();
      const cover = { id: crypto.randomUUID(), name: dish.title + '.webp', type: blob.type };
      await onSave(
        {
          id: crypto.randomUUID(),
          title: dish.title,
          category: dish.category,
          date: localDateKey(),
          createdAt: Date.now(),
          ingredients: dish.ingredients,
          attachments: [cover],
          coverId: cover.id,
          notes: '',
          steps: dish.steps.map((text) => ({ id: crypto.randomUUID(), text, attachments: [] })),
        },
        { ...cover, file: new File([blob], cover.name, { type: cover.type }) },
      );
      choose(undefined);
    } catch {
      errorToast('未能保存，请检查本机空间或联网重试。');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="inspiration">
      <div className="idea-heading">
        <h2>
          <svg viewBox="0 0 34 34" aria-hidden="true">
            <path
              d="M17 1C19 13 21 15 33 17Q20 19 17 33Q15 20 1 17Q15 14 17 1"
              fill="#ffb718"
              stroke="#34291b"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path d="M28 2v8M24 6h8" stroke="#ec4c2c" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
          厨房灵感
        </h2>
        <div className="idea-actions">
          {ideas.length > batchSize && (
            <button type="button" onClick={changeBatch}>
              <RefreshCw size={16} />
              换一批
            </button>
          )}
          <button type="button" onClick={pick}>
            <Shuffle size={17} />
            随机挑一道
          </button>
        </div>
      </div>
      <div className="dish-grid" aria-live="polite" aria-atomic="true">
        {options.map((idea) => {
          const item = 'recipe' in idea ? idea.recipe : idea.sample;
          return (
            <button
              type="button"
              className="idea-card"
              aria-label={
                'recipe' in idea
                  ? '查看推荐菜谱：' + item.title + '，' + idea.reason
                  : '查看灵感食谱：' + item.title
              }
              key={'recipe' in idea ? 'recipe:' + idea.recipe.id : 'sample:' + idea.sample.picture}
              onClick={() => ('recipe' in idea ? onOpen(idea.recipe) : choose(idea.sample))}
            >
              <span className="dish-cover" aria-hidden="true">
                {'recipe' in idea ? (
                  <RecipeCoverImage recipe={idea.recipe} />
                ) : (
                  <img alt="" src={photo(idea.sample)} />
                )}
              </span>
              <span className="dish-name">
                <span dir="auto" title={item.title}>
                  {item.title}
                </span>
                <ArrowUpRight size={19} />
              </span>
              <span className="dish-meta">
                <span>{item.category || '未分类'}</span>
                {'recipe' in idea ? (
                  idea.reason
                ) : (
                  <>
                    <Clock3 size={14} />
                    {idea.sample.time} 分钟
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {dish && (
        <Drawer
          opened
          position="bottom"
          radius="xl"
          size="min(90dvh, 780px)"
          title="厨房灵感"
          onClose={() => {
            if (!busy) choose(undefined);
          }}
          closeButtonProps={{ 'aria-label': '关闭灵感食谱', disabled: busy }}
        >
          <Stack maw={600} mx="auto" gap="sm" className="idea-preview">
            <img src={photo(dish)} alt={dish.title} />
            <Title order={2}>{dish.title}</Title>
            <Text size="sm" c="dimmed">
              {dish.category} · 约 {dish.time} 分钟
            </Text>
            <Title order={3} size="md">
              食材
            </Title>
            <Text>{dish.ingredients.join('、')}</Text>
            <Title order={3} size="md">
              做法
            </Title>
            {dish.steps.map((step, i) => (
              <div key={step} className="idea-step">
                <strong>{i + 1}</strong>
                {step}
              </div>
            ))}
            <div className="idea-save">
              <Button fullWidth loading={busy} onClick={save} leftSection={<Plus size={19} />}>
                存入我的菜谱
              </Button>
            </div>
          </Stack>
        </Drawer>
      )}
    </section>
  );
}
