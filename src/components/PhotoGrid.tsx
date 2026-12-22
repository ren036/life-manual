import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { PhotoGuide } from '../photoGuides';
import { layoutColumn, visibleCards } from '../photoWindow';

type Column = { items: PhotoGuide[] };
interface Measurements {
  width: number;
  gap: number;
  caption: number;
  top: number;
  bottom: number;
}
// Preserve the full column height for scroll restoration, but keep only nearby cards mounted.
export function PhotoGrid({
  columns,
  children,
}: {
  columns: Column[];
  children: (photo: PhotoGuide) => ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<Measurements>();
  const [focus, setFocus] = useState<string>();
  const count = columns.reduce((sum, c) => sum + c.items.length, 0);
  useLayoutEffect(() => {
    const grid = root.current!;
    const page = grid.closest('.photo-page')!;
    let frame = 0;
    function measure() {
      frame = 0;
      const col = grid.querySelector<HTMLElement>('.scene-column');
      const tile = col?.querySelector<HTMLElement>('.idea-card');
      const cover = tile?.querySelector<HTMLElement>('.dish-cover');
      if (!col || !tile || !cover || !cover.offsetWidth) return;
      const rect = grid.getBoundingClientRect();
      const height = window.innerHeight;
      const step = Math.max(240, Math.floor(height / 2));
      const top = Math.floor(-rect.top / step) * step - height;
      const bottom = top + height * 3 + step;
      const gap = parseFloat(getComputedStyle(col).rowGap);
      const width = cover.getBoundingClientRect().width;
      const caption =
        Math.round(
          (tile.getBoundingClientRect().height - cover.getBoundingClientRect().height) * 16,
        ) / 16;
      setView((prev) =>
        prev &&
        prev.width === width &&
        prev.gap === gap &&
        prev.caption === caption &&
        prev.top === top &&
        prev.bottom === bottom
          ? prev
          : { width, gap, caption, top, bottom },
      );
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    const observer = new ResizeObserver(schedule);
    observer.observe(page);
    observer.observe(grid);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('pageshow', schedule);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('pageshow', schedule);
    };
  }, [columns.length, count]);
  return (
    <div
      ref={root}
      className="photo-grid scene-grid"
      onFocus={(e) => setFocus(e.target.closest<HTMLElement>('[data-photo-key]')?.dataset.photoKey)}
      onBlur={() => setFocus(undefined)}
    >
      {columns.map(({ items }, index) => {
        if (!items.length) return null;
        if (!view)
          return (
            <div key={index} className="scene-column">
              {items.slice(0, 6).map(children)}
            </div>
          );
        const { rows, height } = layoutColumn(items, view.width, view.caption, view.gap);
        const mounted = visibleCards(rows, view.top, view.bottom, focus);
        return (
          <div key={index} className="scene-column" style={{ position: 'relative', height }}>
            {mounted.map(({ photo, top }) => (
              <div
                key={photo.id}
                data-photo-key={photo.id}
                style={{ position: 'absolute', insetInline: 0, top }}
              >
                {children(photo)}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
