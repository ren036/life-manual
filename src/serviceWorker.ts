type ApplyUpdate = () => void;
type UpdateListener = (applyUpdate: ApplyUpdate) => void;

const updateListeners = new Set<UpdateListener>();
let waitingWorker: ServiceWorker | null = null;
let updateRequested = false;
const watchedWorkers = new WeakSet<ServiceWorker>();

function applyWaitingUpdate() {
  if (!waitingWorker) return;
  updateRequested = true;
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
}

function announceUpdate(worker: ServiceWorker) {
  // WebKit may already report the first install as controller before statechange fires.
  const current = navigator.serviceWorker.controller;
  if (!current || current === worker || current.scriptURL === worker.scriptURL) return;
  waitingWorker = worker;
  updateListeners.forEach((listener) => listener(applyWaitingUpdate));
}

function watchInstallingWorker(worker: ServiceWorker) {
  if (watchedWorkers.has(worker)) return;
  watchedWorkers.add(worker);
  const checkState = () => {
    if (worker.state === 'installed' && navigator.serviceWorker.controller) {
      announceUpdate(worker);
    }
  };
  worker.addEventListener('statechange', checkState);
  checkState();
}

function unregisterLegacyReminders(registration: ServiceWorkerRegistration) {
  const { periodicSync } = registration as ServiceWorkerRegistration & {
    periodicSync?: { unregister: (tag: string) => Promise<void> };
  };
  void periodicSync?.unregister('life-manual-reminders').catch(() => undefined);
}

async function latestDeploymentVersion(manual: boolean) {
  try {
    const response = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) throw Error('版本检查失败');
    const value = (await response.json()) as { deployedAt?: unknown };
    if (typeof value.deployedAt !== 'string' || !value.deployedAt) throw Error('缺少构建时间');
    return value.deployedAt;
  } catch (error) {
    if (manual) throw error;
    return __DEPLOYED_AT__;
  }
}

export async function checkForUpdate(manual = false) {
  const deployedAt = await latestDeploymentVersion(manual);
  const registration = await navigator.serviceWorker.register(
    `/service-worker.js?v=${encodeURIComponent(deployedAt)}`,
    { updateViaCache: 'none' },
  );
  unregisterLegacyReminders(registration);

  if (registration.waiting && navigator.serviceWorker.controller) {
    announceUpdate(registration.waiting);
  }
  if (registration.installing) watchInstallingWorker(registration.installing);
  registration.addEventListener('updatefound', () => {
    if (registration.installing) watchInstallingWorker(registration.installing);
  });
  return deployedAt !== __DEPLOYED_AT__ || !!registration.waiting;
}

export function onAppUpdateAvailable(listener: UpdateListener) {
  updateListeners.add(listener);
  if (waitingWorker) listener(applyWaitingUpdate);
  return () => {
    updateListeners.delete(listener);
  };
}

export function registerServiceWorker() {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!updateRequested) return;
    updateRequested = false;
    window.location.reload();
  });

  const check = () => void checkForUpdate().catch(() => undefined);
  window.addEventListener('load', check);
  window.addEventListener('online', check);
}
