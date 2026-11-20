import { Bookmark, Check, Utensils } from 'lucide-react';
import { recipeCover } from '../attachments';
import type { Recipe } from '../types';
import { AttachmentPreview } from './AttachmentPreview';

export function RecipeCard({
  recipe,
  onClick,
  selected,
}: {
  recipe: Recipe;
  onClick: () => void;
  selected?: boolean;
}) {
  const cover = recipeCover(recipe);
  const placeholder = <Utensils size={32} strokeWidth={1.2} />;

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
        {cover.available ? (
          <AttachmentPreview id={cover.id} enabled alt="" fallback={placeholder} />
        ) : (
          placeholder
        )}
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
        {recipe.title}
      </span>
    </button>
  );
}
