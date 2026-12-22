import { Excerpt, Highlight } from './SearchMatches';
import { RecipeArt } from './RecipeArt';
import { Bookmark, Check } from 'lucide-react';
import { recipeCover } from '../attachments';
import type { Recipe } from '../types';
import { AttachmentPreview } from './AttachmentPreview';

export function RecipeCoverImage({ recipe }: { recipe: Recipe }) {
  const cover = recipeCover(recipe);
  const placeholder = <RecipeArt title={recipe.title} />;
  return cover.available ? (
    <AttachmentPreview id={cover.id} enabled alt="" fallback={placeholder} />
  ) : (
    placeholder
  );
}

export function RecipeCard({
  recipe,
  onClick,
  selected,
  terms = [],
}: {
  recipe: Recipe;
  onClick: () => void;
  selected?: boolean;
  terms?: string[];
}) {
  return (
    <button
      type="button"
      className="recipe-entry"
      onClick={onClick}
      aria-label={(selected === undefined ? '打开菜谱：' : '选择菜谱：') + recipe.title}
      aria-description={recipe.favorite ? '已收藏' : undefined}
      aria-pressed={selected}
    >
      <span className="recipe-entry-image" aria-hidden="true">
        <RecipeCoverImage recipe={recipe} />
        {recipe.favorite && (
          <span className="recipe-entry-favorite">
            <Bookmark size={14} fill="currentColor" />
          </span>
        )}
        {selected !== undefined && (
          <span className="recipe-entry-selection">
            {selected && <Check size={14} strokeWidth={2.5} />}
          </span>
        )}
      </span>
      <span className="recipe-entry-title" dir="auto" title={recipe.title}>
        <Highlight text={recipe.title} terms={terms} />
      </span>
      {!terms.length && (
        <span className="dish-meta">
          <span>{recipe.category || '未分类'}</span>
          {recipe.cookingRecords?.length
            ? '做过 ' + recipe.cookingRecords.length + ' 次'
            : '还没做过'}
        </span>
      )}
      {!!terms.length && <Excerpt record={{ kind: 'recipe', item: recipe }} terms={terms} />}
    </button>
  );
}
