export const galleryCache = 'life-manual-gallery-v1';
const appCache = 'life-manual-' + __DEPLOYED_AT__;
export const offlineGroups = {
  core: '应用程序',
  ocr: '图片文字识别',
  pdf: 'PDF 阅读',
};
export type OfflineGroup = keyof typeof offlineGroups;
export const supportsOffline =
  import.meta.env.PROD && 'serviceWorker' in navigator && 'caches' in window;

export async function readOfflineStatus() {
  const manifest = await caches.match('/offline-assets.json', { cacheName: appCache });
  if (!manifest) return null;
  const paths: Record<OfflineGroup, string[]> = await manifest.json();
  const list = async (name: string) =>
    new Set((await (await caches.open(name)).keys()).map((req) => new URL(req.url).pathname));
  const keys = await list(appCache);
  return (Object.keys(offlineGroups) as OfflineGroup[]).map((group) => {
    const total = paths[group].length;
    const count = paths[group].filter((path) => keys.has(path)).length;
    return { group, total, count, ready: count === total && total > 0 };
  });
}
export async function cacheResources(group: OfflineGroup) {
  const active = (await navigator.serviceWorker.getRegistration())?.active;
  if (!active) throw Error('离线服务尚未启动');
  const channel = new MessageChannel();
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('下载超时')), 90000);
      channel.port1.onmessage = (event) => {
        clearTimeout(timer);
        if (event.data) resolve();
        else reject(Error('请检查连接和剩余空间'));
      };
      active.postMessage({ type: 'CACHE_RESOURCES', group }, [channel.port2]);
    });
  } finally {
    channel.port1.close();
  }
}
