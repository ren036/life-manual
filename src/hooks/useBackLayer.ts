import { useLayoutEffect, useRef } from 'react';
import { useModals } from '@mantine/modals';

// Drawers share one same-URL history entry. Nested dialogs consume Back from the
// top down without changing the router location or remounting the underlying page.
const layers = new Set<() => void>();
let guardedUrl = '';
let releasing = false;
let afterRelease: (() => void) | undefined;
const marker = 'lifeManualOverlay';

function arm() {
  if (!layers.size || releasing) return;
  guardedUrl = location.href;
  if (history.state?.[marker]) return;
  history.pushState(
    { ...history.state, idx: (history.state?.idx ?? 0) + 1, [marker]: true },
    '',
    guardedUrl,
  );
}

function onPop(event: PopStateEvent) {
  if (location.href !== guardedUrl) return;
  event.stopImmediatePropagation();
  if (releasing) {
    releasing = false;
    const next = afterRelease;
    afterRelease = undefined;
    guardedUrl = '';
    if (!layers.size) window.removeEventListener('popstate', onPop, true);
    next?.();
    arm();
    return;
  }
  const close = [...layers].at(-1);
  if (!close) return;
  // The editor may be busy or may fail to persist a draft. Keep it protected
  // until its actual unmount rather than assuming the close always succeeds.
  arm();
  close();
}

export function useBackLayer(open: boolean, close: () => void) {
  const ref = useRef(close);
  ref.current = close;
  useLayoutEffect(() => {
    if (!open) return;
    const handler = () => ref.current();
    layers.add(handler);
    window.addEventListener('popstate', onPop, true);
    arm();
    return () => {
      layers.delete(handler);
      // StrictMode remounts and switching between drawers should reuse the entry.
      queueMicrotask(() => {
        if (layers.size || releasing) return;
        if (history.state?.[marker]) {
          releasing = true;
          history.back();
        } else {
          guardedUrl = '';
          window.removeEventListener('popstate', onPop, true);
        }
      });
    };
  }, [open]);
}

export function useConfirmBack() {
  const { modals, closeModal } = useModals();
  const top = modals.at(-1);
  useBackLayer(!!top, () => {
    if (top) closeModal(top.id, true);
  });
}

// Opening a record directly from a drawer should leave one Back step to the list.
export function navigateFromLayer(go: (replace: boolean) => void) {
  if (releasing) afterRelease = () => go(false);
  else go(!!history.state?.[marker]);
}
