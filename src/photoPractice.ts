import type { PhotoGuide, Scene } from './photoGuides';

export type PlanItem = { id: string; done: boolean };
export function changePlan(list: PlanItem[], id: string, action: 'toggle' | 'complete' | 'resume') {
  if (action === 'toggle')
    return list.some((item) => item.id === id)
      ? list.filter((item) => item.id !== id)
      : [...list, { id, done: false }];
  return list.map((item) => (item.id === id ? { id, done: action === 'complete' } : item));
}
export function recentPhotos(ids: string[], id: string) {
  return [id, ...ids.filter((v) => v !== id)].slice(0, 20);
}

export const exercises = [
  { field: 'position', label: '先找机位' },
  { field: 'composition', label: '再排画面' },
  { field: 'light', label: '最后看光线' },
] as const;

// The gallery's inspiration pool already interleaves scenes and topics.
export function practiceSet(pool: PhotoGuide[], scene: Scene, topic: string, round: number) {
  const list = pool.filter((photo) => photo.subject === scene && (!topic || photo.label === topic));
  const stride = list.length > 3 ? Math.min(3, list.length - 3) : 1;
  return list.slice(0, 3).map((_, i) => list[(round * stride + i) % list.length]);
}

export const practiceTips: Record<Scene, string> = {
  人像: '先让对方放松肩膀，身体侧一点。拍完一张再换动作。',
  美食: '先选一盘主菜，把桌面杂物移开，试试窗边的自然光。',
  自然风光: '先选远处的视觉重点，再决定要留多少天空。',
  城市街拍: '先定好街道和建筑的位置，等人走进画面再拍。',
  花草植物: '先找一朵花或一片叶子，换个角度避开杂乱的背景。',
  动物: '放低手机，等它看过来。保持距离，别用闪光灯。',
  旅行: '找到一处让你记住这里的标志，再把人或行李放进画面。',
  日常生活: '拍一件正在发生的小事，试着把手上的动作也拍进去。',
  静物: '先摆好一件物品，再加一件颜色相近的小物做陪衬。',
  特殊天气: '从有遮挡的地方拍，找一处能体现天气的反光或轮廓。',
  建筑: '打开网格，对齐一条竖线，试试正面和低角度的区别。',
  运动: '站在运动路线之外，提前构好图，给前进方向留空间。',
  创意摄影: '只选一种颜色或一组重复纹理，靠近一点再看。',
  夜景: '找个支点稳住手机，试试用 3 秒倒计时减少抖动。',
};
