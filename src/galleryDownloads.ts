import { useSyncExternalStore } from 'react';
import { galleryCache, supportsOffline } from './offline';
import { photographs } from './photoGallery';
import type { PhotoGuide } from './photoGuides';

interface Snapshot {
  online: boolean;
  cached: Set<string>;
  ready: boolean;
  active?: string;
  removing?: boolean;
  message?: string;
}

let state: Snapshot = { online: navigator.onLine, cached: new Set(), ready: false };
const listeners = new Set<() => void>();
let controller: AbortController | undefined;

// Only interrupt outstanding requests. Completed files are already committed
// separately to Cache Storage. Never restart a manually paused transfer.
function waitForForeground(signal: AbortSignal) {
  if (!document.hidden || signal.aborted) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const wake = () => {
      if (document.hidden && !signal.aborted) return;
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('pageshow', wake);
      signal.removeEventListener('abort', wake);
      resolve();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('pageshow', wake);
    signal.addEventListener('abort', wake);
  });
}

async function savePhoto(cache: Cache, photo: PhotoGuide, signal: AbortSignal) {
  if (signal.aborted) throw new DOMException('暂停', 'AbortError');
  const request = new AbortController();
  const stop = () => request.abort();
  const timer = setTimeout(stop, 25000);
  signal.addEventListener('abort', stop);
  try {
    const response = await fetch(photo.source!, { signal: request.signal });
    if (response.status !== 200 || !response.headers.get('content-type')?.startsWith('image/webp'))
      throw Error('未收到照片');
    const blob = await response.blob();
    if (blob.size !== photo.bytes) throw Error('照片不完整');
    await cache.put(
      photo.source!,
      new Response(blob, { headers: { 'Content-Type': 'image/webp' } }),
    );
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
  }
}
let revision = 0;
function update(change: Partial<Snapshot>) {
  state = { ...state, ...change };
  listeners.forEach((notify) => notify());
}
export async function readGallery() {
  if (!supportsOffline || state.active) return;
  const current = ++revision;
  try {
    const keys = await (await caches.open(galleryCache)).keys();
    const paths = new Set(keys.map((req) => new URL(req.url).pathname));
    if (current === revision)
      update({
        ready: true,
        cached: new Set(photographs.filter((p) => paths.has(p.source!)).map((p) => p.id)),
      });
  } catch {
    if (current === revision)
      update({ ready: false, message: '无法读取缓存，请检查浏览器存储权限。' });
  }
}
function network() {
  update({ online: navigator.onLine });
  if (!navigator.onLine) pauseDownload();
  void readGallery();
}
function subscribe(notify: () => void) {
  if (!listeners.size) {
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    window.addEventListener('focus', network);
    network();
  }
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
    if (!listeners.size) {
      window.removeEventListener('online', network);
      window.removeEventListener('offline', network);
      window.removeEventListener('focus', network);
    }
  };
}
export const useGalleryDownloads = () => useSyncExternalStore(subscribe, () => state);
export function pauseDownload() {
  if (!state.removing) controller?.abort();
}

export async function transfer(name: string, photos: PhotoGuide[], removing = false) {
  if (!state.ready || state.active || (!removing && !state.online)) return;
  const queue = photos.filter((p) => p.credit && state.cached.has(p.id) === removing);
  if (!queue.length) return;
  if (
    removing &&
    !window.confirm(
      '移除「' + name + '」中的 ' + queue.length + ' 张离线照片？收藏标记和自己导入的照片会保留。',
    )
  )
    return;
  ++revision;
  const task = new AbortController();
  controller = task;
  update({ active: name, removing, message: '' });
  let failed = 0;
  let full = false;
  const cached = new Set(state.cached);
  let changed = 0;
  let requests = new AbortController();
  const interrupt = () => requests.abort();
  const visibility = () => {
    if (document.hidden) interrupt();
    else if (!task.signal.aborted && requests.signal.aborted) requests = new AbortController();
  };
  if (!removing) {
    task.signal.addEventListener('abort', interrupt);
    window.addEventListener('offline', pauseDownload);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pageshow', visibility);
  }
  try {
    const cache = await caches.open(galleryCache);
    async function worker() {
      while (queue.length && !task.signal.aborted && !full) {
        if (!removing && document.hidden) {
          await waitForForeground(task.signal);
          continue;
        }
        const photo = queue.shift()!;
        const signal = requests.signal;
        const path = photo.source!;
        try {
          if (removing) {
            await cache.delete(path, { ignoreVary: true });
            cached.delete(photo.id);
          } else {
            await savePhoto(cache, photo, signal);
            cached.add(photo.id);
          }
          if (++changed % 6 === 0) update({ cached: new Set(cached) });
        } catch (error) {
          if (!removing && signal.aborted) {
            if (!task.signal.aborted) queue.unshift(photo);
            continue;
          }
          if (error instanceof DOMException && error.name === 'QuotaExceededError') full = true;
          failed++;
          if (!navigator.onLine && !removing) task.abort();
        }
      }
    }
    await Promise.all(Array.from({ length: 3 }, worker));
    update({
      cached,
      message: full
        ? '本机空间不足，请清理后继续。'
        : task.signal.aborted
          ? '已暂停，下次可继续。'
          : failed
            ? '部分照片未完成，请检查网络和空间后重试。'
            : name + (removing ? '已移除' : '已可离线浏览'),
    });
  } catch {
    update({ message: '无法访问离线缓存，请检查浏览器存储权限。' });
  } finally {
    task.signal.removeEventListener('abort', interrupt);
    window.removeEventListener('offline', pauseDownload);
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pageshow', visibility);
    controller = undefined;
    update({ active: undefined, removing: false });
    void readGallery();
  }
}
