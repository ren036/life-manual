import { checkpointPage, forgetResume } from '../resumePage';
import { useSessionStorage } from '@mantine/hooks';
import { useLayoutEffect } from 'react';

export function usePageState<T>(key: string, defaultValue: T) {
  return useSessionStorage<T>({
    key: 'life-manual-view:' + key,
    defaultValue,
    getInitialValueInEffect: false,
  });
}

const scrollPositions = new Map<string, number>();
let resetVersion = 0;
export function resetPageState() {
  resetVersion++;
  forgetResume();
  scrollPositions.clear();
  try {
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith('life-manual-view:')) sessionStorage.removeItem(key);
  } catch {
    /* Session storage may be disabled. */
  }
}
const prefix = 'life-manual-view:scroll:';
function savePosition(path: string, top: number) {
  scrollPositions.set(path, top);
  try {
    sessionStorage.setItem(prefix + path, String(top));
  } catch {
    /* Storage may be disabled. */
  }
}
export function rememberPageScroll(pathname: string) {
  savePosition(pathname, window.scrollY);
}
export function usePageScroll(pathname: string, ready: boolean) {
  useLayoutEffect(() => {
    if (!ready) return;
    const version = resetVersion;
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    let top = scrollPositions.get(pathname);
    if (top === undefined) {
      try {
        top = Number(sessionStorage.getItem(prefix + pathname)) || 0;
      } catch {
        top = 0;
      }
    }
    const destination = top;
    let restoring = destination > 0;
    let timer: number | undefined;
    const resize =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(() => {
            if (restoring) window.scrollTo(0, destination);
          });
    const stop = () => {
      restoring = false;
      resize?.disconnect();
    };
    const remember = () => {
      if (restoring) return;
      const position = Math.max(0, window.scrollY);
      scrollPositions.set(pathname, position);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => savePosition(pathname, position), 180);
    };
    const flush = () =>
      version === resetVersion &&
      savePosition(pathname, scrollPositions.get(pathname) ?? destination);
    const checkpoint = () => {
      if (version !== resetVersion) return;
      const top = restoring ? destination : Math.max(0, window.scrollY);
      window.clearTimeout(timer);
      savePosition(pathname, top);
      checkpointPage(pathname, top);
    };
    const visibility = () => {
      if (document.hidden) checkpoint();
      else forgetResume();
    };
    window.scrollTo(0, destination);
    const frame = requestAnimationFrame(() => {
      window.scrollTo(0, destination);
      if (restoring && window.scrollY < destination - 1) resize?.observe(document.body);
      else stop();
    });
    const timeout = window.setTimeout(stop, 1400);
    window.addEventListener('scroll', remember, { passive: true });
    window.addEventListener('pagehide', checkpoint);
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('freeze', checkpoint);
    const inputEvents = ['wheel', 'pointerdown', 'keydown', 'touchstart'];
    for (const event of inputEvents) window.addEventListener(event, stop, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timeout);
      clearTimeout(timer);
      stop();
      flush();
      window.removeEventListener('scroll', remember);
      window.removeEventListener('pagehide', checkpoint);
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('freeze', checkpoint);
      for (const event of inputEvents) window.removeEventListener(event, stop);
      window.history.scrollRestoration = previous;
    };
  }, [pathname, ready]);
}
