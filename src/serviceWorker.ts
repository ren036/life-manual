type ApplyUpdate = () => void;
type UpdateListener = (applyUpdate: ApplyUpdate) => void;

const updateListeners = new Set<UpdateListener>();
let waitingWorker: ServiceWorker | null = null;
let updateRequested = false;
const watchedWorkers = new WeakSet<ServiceWorker>();
const watchedRegistrations = new WeakSet<ServiceWorkerRegistration>();
let checking: Promise<boolean> | undefined;

function applyWaitingUpdate() {
  if (!waitingWorker) return;
  // Another window can activate an update while this page still has the old JS.
  if (waitingWorker.state === 'activated' || waitingWorker === navigator.serviceWorker.controller) {
    window.location.reload();
    return;
  }
  updateRequested = true;
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
}

function announceUpdate(worker: ServiceWorker, manual = false) {
  const build = new URL(worker.scriptURL).searchParams.get('v');
  if (!build || build === __DEPLOYED_AT__ || (!manual && worker === waitingWorker)) return;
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

async function latestDeploymentVersion() {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw Error('版本检查失败');
    const value = (await response.json()) as { deployedAt?: unknown };
    if (typeof value.deployedAt !== 'string' || !value.deployedAt) throw Error('缺少构建时间');
    return value.deployedAt;
  } finally {
    window.clearTimeout(timeout);
  }
}

async function inspectDeployment(manual: boolean) {
  const service = navigator.serviceWorker;
  const existing = await service.getRegistration();
  if (existing?.waiting) announceUpdate(existing.waiting, manual);
  // A failed probe must not re-register an old build over a pending upgrade.
  const deployedAt = await latestDeploymentVersion();
  const url = new URL(
    '/service-worker.js?v=' + encodeURIComponent(deployedAt),
    window.location.origin,
  );
  const candidate = existing?.installing ?? existing?.waiting ?? existing?.active;
  const registration =
    existing && candidate?.scriptURL === url.href
      ? existing
      : await service.register(url.href, { updateViaCache: 'none' });

  if (!watchedRegistrations.has(registration)) {
    watchedRegistrations.add(registration);
    unregisterLegacyReminders(registration);
    registration.addEventListener('updatefound', () => {
      if (registration.installing) watchInstallingWorker(registration.installing);
    });
  }
  if (registration.installing) watchInstallingWorker(registration.installing);
  if (registration.waiting) announceUpdate(registration.waiting);
  if (registration.active?.scriptURL === url.href && registration.active.state === 'activated')
    announceUpdate(registration.active, manual);
  return deployedAt !== __DEPLOYED_AT__ || !!registration.waiting;
}

export function checkForUpdate(manual = false) {
  checking ??= inspectDeployment(manual).finally(() => {
    checking = undefined;
  });
  return checking;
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
    if (updateRequested) {
      updateRequested = false;
      window.location.reload();
    } else if (navigator.serviceWorker.controller) {
      announceUpdate(navigator.serviceWorker.controller);
    }
  });

  // An installed app can stay alive across many launches with no new load event.
  let lastCheck = 0;
  let timer: number | undefined;
  const check = () => {
    window.clearTimeout(timer);
    if (document.hidden || !navigator.onLine) return;
    lastCheck = Date.now();
    timer = window.setTimeout(check, 5 * 60_000);
    void checkForUpdate().catch(() => undefined);
  };
  const onFocus = () => {
    // Focus usually follows visibilitychange, and can also fire for every dialog.
    if (Date.now() - lastCheck >= 10_000) check();
  };
  document.addEventListener('visibilitychange', check);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) check();
  });
  window.addEventListener('focus', onFocus);
  window.addEventListener('online', check);
  window.addEventListener('offline', () => window.clearTimeout(timer));
  check();
}
