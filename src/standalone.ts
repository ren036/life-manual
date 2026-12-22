// Standalone WebKit can have a different storage container from Safari.
export function isStandalone() {
  return (
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches
  );
}

export async function requestPersistentStorage() {
  const storage = navigator.storage;
  if (!storage?.persist) return false;
  const granted = (await storage.persisted?.()) || (await storage.persist());
  window.dispatchEvent(new CustomEvent('life-manual:persistence', { detail: granted }));
  return granted;
}

let attempted = false;
export function protectStandaloneData() {
  if (attempted || !isStandalone() || !navigator.storage?.persist) return;
  attempted = true;
  void requestPersistentStorage().catch(() => {
    /* Manual retry is available in Settings. */
  });
}
