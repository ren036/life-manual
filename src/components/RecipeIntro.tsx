import { Highlight } from './SearchMatches';
import { ShoppingCart } from 'lucide-react';
import { useShoppingList } from '../hooks/useShoppingList';
import { inGroceryList } from '../shoppingList';
import { ShoppingListDrawer } from './ShoppingListDrawer';
import { Button, Group } from '@mantine/core';
import { Bookmark, Check, ChefHat } from 'lucide-react';
import { useState } from 'react';
import { localDateKey } from '../dueDates';
import type { Attachment, Recipe } from '../types';
import { CookingMode } from './CookingMode';
import { DetailAttachment } from './DetailAttachment';
import { ShareRecord } from './ShareRecord';

interface Props {
  recipe: Recipe;
  cover?: Attachment;
  hasImage: boolean;
  lastDate?: string;
  onToggleFavorite?: (item: Recipe) => void;
  onOpenRecipe: (id: string) => boolean;
  onFinish: (extra: boolean) => void;
  pending: boolean;
  onCookedToday: (item: Recipe) => Promise<void>;
}
export function RecipeIntro({
  recipe,
  cover,
  hasImage,
  lastDate,
  onToggleFavorite,
  onCookedToday,
  onFinish,
  onOpenRecipe,
  pending,
}: Props) {
  const shopping = useShoppingList();
  const included = shopping.list && inGroceryList(shopping.list, recipe);
  const [reading, setReading] = useState(false);
  const [recording, setRecording] = useState(false);
  const readable = !!(
    hasImage ||
    recipe.ingredients.length ||
    recipe.steps?.length ||
    recipe.notes
  );
  return (
    <>
      <header className="recipe-intro" data-photo={!!cover || undefined}>
        {cover && (
          <div className="recipe-portrait">
            <DetailAttachment attachment={cover} cover />
          </div>
        )}
        <div className="recipe-intro-copy">
          <div className="recipe-labels">
            <span>
              <Highlight field="category" text={recipe.category} />
            </span>
            {recipe.tags?.map((tag) => (
              <span key={tag}>
                #<Highlight field="tag" text={tag} />
              </span>
            ))}
          </div>
          <h1>
            <Highlight field="title" text={recipe.title} />
          </h1>
          <div className="recipe-history">
            <time dateTime={localDateKey(new Date(recipe.createdAt))}>
              {new Date(recipe.createdAt).toLocaleDateString('zh-CN')}
            </time>
            <span role="status">
              {lastDate
                ? '已做 ' +
                  recipe.cookingRecords?.length +
                  ' 次 · ' +
                  (lastDate === localDateKey() ? '今天做过' : '上次 ' + lastDate)
                : '还没做过'}
            </span>
          </div>
          <Group gap={4} className="recipe-tools">
            <Button
              variant="subtle"
              size="compact-sm"
              aria-pressed={!!recipe.favorite}
              leftSection={<Bookmark size={16} fill={recipe.favorite ? 'currentColor' : 'none'} />}
              onClick={() => onToggleFavorite?.(recipe)}
            >
              {recipe.favorite ? '已收藏' : '收藏'}
            </Button>
            <ShareRecord item={recipe} />
            <Button
              variant="subtle"
              size="compact-sm"
              leftSection={<ShoppingCart size={16} />}
              disabled={!shopping.list}
              onClick={() => (included ? shopping.setOpen(true) : shopping.generate([recipe]))}
            >
              {shopping.failed ? '清单读取失败' : included ? '查看采购清单' : '加入采购清单'}
            </Button>
          </Group>
          <div className="recipe-actions">
            {readable && (
              <Button leftSection={<ChefHat size={19} />} onClick={() => setReading(true)}>
                开始做菜
              </Button>
            )}
            <Button
              variant="light"
              leftSection={<Check size={17} />}
              loading={recording}
              onClick={async () => {
                setRecording(true);
                try {
                  await onCookedToday(recipe);
                } finally {
                  setRecording(false);
                }
              }}
            >
              {lastDate === localDateKey() ? '再记一次' : '今天做了'}
            </Button>
          </div>
        </div>
      </header>
      {shopping.open && shopping.list && (
        <ShoppingListDrawer
          recipes={[recipe]}
          list={shopping.list}
          onRecipe={(id) => {
            if (id === recipe.id) shopping.setOpen(false);
            else if (onOpenRecipe(id)) shopping.visitRecipe();
          }}
          onChange={shopping.save}
          notice={shopping.notice}
          onClose={() => shopping.setOpen(false)}
        />
      )}
      {reading && (
        <CookingMode
          recipe={recipe}
          pending={pending}
          onRecord={(extra) => {
            setReading(false);
            onFinish(extra);
          }}
          onClose={() => setReading(false)}
        />
      )}
    </>
  );
}
