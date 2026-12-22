// Storage events reach other windows only. Share invalidations, never record contents.
const key = 'life-manual:changed';
type Change = 'records' | 'reset' | 'shopping';
export function announceChange(kind: Change) {
  try {
    localStorage.setItem(key, kind + ':' + crypto.randomUUID());
  } catch {
    // IndexedDB has committed already. A blocked localStorage must not report a failed write.
  }
}
export function watchChanges(listener: (kind: Change) => void) {
  const receive = (event: StorageEvent) => {
    if (event.key !== key) return;
    const kind = event.newValue?.split(':')[0];
    if (kind === 'records' || kind === 'reset' || kind === 'shopping') listener(kind);
  };
  window.addEventListener('storage', receive);
  return () => window.removeEventListener('storage', receive);
}
