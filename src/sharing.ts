import type { Recipe, DocumentItem } from './types';
import { recordAttachments } from './attachments';

export function sharingFiles(item: Recipe | DocumentItem) {
  return [...recordAttachments(item), ...(item.steps ?? []).flatMap((step) => step.attachments)];
}

export function sharingText(item: Recipe | DocumentItem) {
  const recipe = 'ingredients' in item;
  const steps = (item.steps ?? []).map((step, i) => i + 1 + '. ' + (step.text || '见步骤附件'));
  return [
    item.title,
    item.category,
    recipe && item.ingredients.length ? '食材\n' + item.ingredients.join('、') : '',
    steps.length ? (recipe ? '做法' : '操作步骤') + '\n' + steps.join('\n') : '',
    recipe ? item.notes && '备注\n' + item.notes : item.description,
  ]
    .filter(Boolean)
    .join('\n\n');
}
