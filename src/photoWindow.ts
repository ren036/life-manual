import type { PhotoGuide } from './photoGuides';

export function layoutColumn(items: PhotoGuide[], width: number, caption: number, gap: number) {
  let y = 0;
  const rows = items.map((photo) => {
    const ratio = photo.credit ? photo.credit.height / photo.credit.width : 4 / 3;
    const top = y;
    const bottom = top + width * ratio + caption;
    y = bottom + gap;
    return { photo, top, bottom };
  });
  return { rows, height: Math.max(0, y - gap) };
}

type Rows = ReturnType<typeof layoutColumn>['rows'];
export function visibleCards(rows: Rows, top: number, bottom: number, focus?: string) {
  const selected = rows.filter((r) => r.photo.id === focus || (r.bottom >= top && r.top <= bottom));
  // Keep an element for measurement if restoration or a filter change temporarily
  // places this column entirely above or below the viewport.
  if (!selected.length && rows.length) return [rows[top > 0 ? rows.length - 1 : 0]];
  return selected;
}
