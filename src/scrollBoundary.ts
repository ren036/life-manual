// Only use a blocking touch listener on engines without native overscroll control.
export function installScrollBoundary() {
  if (CSS.supports('overscroll-behavior-y', 'none')) return;

  let gesture: { x: number; y: number; area: Element } | undefined;
  document.addEventListener(
    'touchstart',
    (event) => {
      gesture = undefined;
      if (event.touches.length !== 1 || (window.visualViewport?.scale ?? 1) !== 1) return;
      const target = event.target;
      if (!(target instanceof Element) || target.closest('input[type="range"], [contenteditable]'))
        return;
      const { clientX: x, clientY: y } = event.touches[0];
      // The nearest actual scroller owns the gesture until the finger lifts.
      for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
        if (
          el.scrollHeight > el.clientHeight &&
          /^(auto|scroll)$/.test(getComputedStyle(el).overflowY)
        ) {
          gesture = { x, y, area: el };
          return;
        }
      }
      gesture = { x, y, area: document.scrollingElement ?? document.documentElement };
    },
    { passive: true, capture: true },
  );
  document.addEventListener(
    'touchmove',
    (event) => {
      if (!gesture || !event.cancelable || event.touches.length !== 1) return;
      const { clientX: x, clientY: y } = event.touches[0];
      const { area } = gesture;
      const dx = x - gesture.x;
      const dy = y - gesture.y;
      gesture.x = x;
      gesture.y = y;
      if (Math.abs(dy) <= Math.abs(dx)) return;
      const end = area.scrollHeight - area.clientHeight;
      if (dy > 0 ? area.scrollTop <= 0 : area.scrollTop >= end - 1) event.preventDefault();
    },
    { passive: false },
  );
  const clear = () => {
    gesture = undefined;
  };
  document.addEventListener('touchend', clear, { passive: true });
  document.addEventListener('touchcancel', clear, { passive: true });
}
