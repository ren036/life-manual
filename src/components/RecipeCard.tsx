import { Bookmark, Check } from 'lucide-react';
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

  return (
    <button
      type="button"
      className="recipe-card"
      onClick={onClick}
      aria-label={(selected === undefined ? '打开菜谱：' : '选择菜谱：') + recipe.title}
      aria-description={recipe.favorite ? '已收藏' : undefined}
      aria-pressed={selected}
    >
      {cover.available && <AttachmentPreview id={cover.id} enabled alt="" fallback={null} />}
      <span className="recipe-card-caption">
        <span className="recipe-card-title" dir="auto">
          {recipe.title}
        </span>
      </span>
      {recipe.favorite && (
        <span className="recipe-card-favorite" aria-hidden="true">
          <Bookmark size={14} />
        </span>
      )}
      {selected !== undefined && (
        <span className="recipe-card-selection" aria-hidden="true">
          {selected && <Check size={14} strokeWidth={2.5} />}
        </span>
      )}
    </button>
  );
}
