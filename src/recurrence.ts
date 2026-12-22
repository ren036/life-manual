import type { TaskItem } from './types';

export function repeatLabel(task: TaskItem): string {
  if (!task.repeat || task.repeat === '不重复') return '';
  const interval = Math.max(1, task.repeatInterval || 1);
  if (task.repeat !== '自定义') return task.repeat;
  return `每 ${interval} ${task.repeatUnit || '天'}`;
}
