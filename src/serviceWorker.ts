type ApplyUpdate = () => void;
type UpdateListener = (applyUpdate: ApplyUpdate) => void;

const updateListeners = new Set<UpdateListener>();
let waitingWorker: ServiceWorker | null = null;
let updateRequested = false;
const watchedWorkers = new WeakSet<ServiceWorker>();
const watchedRegistrations = new WeakSet<ServiceWorkerRegistration>();
let checking: Promise<boolean> | undefined;

interface Deployment {
  deployedAt: string;
  version?: string;
  commit?: string;
}
type UpdatePhase = 'idle' | 'current' | 'downloading' | 'ready' | 'applying' | 'failed';
type Progress = { done: number; total: number };
type UpdateStatus = {
  phase: UpdatePhase;
  website?: Deployment;
  error?: string;
  progress?: Progress;
};
let status: UpdateStatus = { phase: 'idle' };
const subscribers = new Set<() => void>();
export function subscribeToUpdates(listener: () => void) {
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}
export const getUpdateStatus = () => status;
let progressTimeout: number | undefined;
function report(phase: UpdatePhase, website?: Deployment, error?: string, progress?: Progress) {
  window.clearTimeout(progressTimeout);
  status = { phase, website, error, progress };
  if (phase === 'downloading' || phase === 'applying') {
    progressTimeout = window.setTimeout(
      () => {
        updateRequested = false;
        report(
          'failed',
          website,
          phase === 'downloading'
            ? '下载时间过长，请检查网络后重试。'
            : '切换版本超时，请重新检查。',
        );
      },
      phase === 'downloading' ? 60000 : 15000,
    );
  }
  subscribers.forEach((listener) => listener());
}

const updateErrors = {
  storage: '设备可用空间不足，请腾出空间后重试。请勿清除本站数据。',
  version: '网站正在切换版本，请稍后重新检查。',
  timeout: '下载超时，已保留本次下载的资源，请重新检查更新。',
  download: '新版资源安装失败，请检查网络后重试。',
};

function handleProgress(event: MessageEvent) {
  const data = event.data;
  if (
    data?.type !== 'UPDATE_PROGRESS' ||
    status.phase !== 'downloading' ||
    data.version !== status.website?.deployedAt
  )
    return;
  if (data.reason && Object.hasOwn(updateErrors, data.reason)) {
    report('failed', status.website, updateErrors[data.reason as keyof typeof updateErrors]);
    return;
  }
  const { done, total } = data;
  if (
    Number.isInteger(done) &&
    Number.isInteger(total) &&
    total > 0 &&
    done <= total &&
    done > (status.progress?.done ?? -1)
  ) {
    // Only real progress extends the inactivity timeout.
    report('downloading', status.website, undefined, { done, total });
  }
}

export function applyWaitingUpdate() {
  if (!waitingWorker) return;
  // Another window can activate an update while this page still has the old JS.
  if (waitingWorker.state === 'activated' || waitingWorker === navigator.serviceWorker.controller) {
    window.location.reload();
    return;
  }
  if (waitingWorker.state === 'redundant') {
    report('failed', status.website, '此更新已过期，请重新检查。');
    return;
  }
  updateRequested = true;
  report('applying', status.website);
  try {
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  } catch {
    updateRequested = false;
    report('failed', status.website, '无法切换到新版本，请重新检查。');
  }
}

function announceUpdate(worker: ServiceWorker, manual = false) {
  const build = new URL(worker.scriptURL).searchParams.get('v');
  if (!build || build === __DEPLOYED_AT__ || (!manual && worker === waitingWorker)) return;
  waitingWorker = worker;
  report('ready', status.website?.deployedAt === build ? status.website : { deployedAt: build });
  updateListeners.forEach((listener) => listener(applyWaitingUpdate));
}

function watchInstallingWorker(worker: ServiceWorker) {
  if (watchedWorkers.has(worker)) return;
  watchedWorkers.add(worker);
  const checkState = () => {
    if (worker.state === 'installed' && navigator.serviceWorker.controller) {
      announceUpdate(worker);
    }
    if (
      worker.state === 'redundant' &&
      status.phase === 'downloading' &&
      new URL(worker.scriptURL).searchParams.get('v') === status.website?.deployedAt
    ) {
      report('failed', status.website, '新版资源安装失败，请检查网络和可用空间后重试。');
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

async function latestDeploymentVersion(): Promise<Deployment> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw Error('版本检查失败');
    const value = (await response.json()) as Partial<Deployment>;
    if (typeof value.deployedAt !== 'string' || !value.deployedAt) throw Error('缺少构建时间');
    return {
      deployedAt: value.deployedAt,
      version: typeof value.version === 'string' ? value.version : undefined,
      commit: typeof value.commit === 'string' ? value.commit.slice(0, 7) : undefined,
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

async function registerBuild(url: string) {
  let timeout: number | undefined;
  try {
    return await Promise.race([
      navigator.serviceWorker.register(url, { updateViaCache: 'none' }),
      new Promise<never>((_, reject) => {
        timeout = window.setTimeout(() => reject(Error('注册更新服务超时')), 30000);
      }),
    ]);
  } finally {
    window.clearTimeout(timeout);
  }
}

async function inspectDeployment(manual: boolean) {
  const service = navigator.serviceWorker;
  const existing = await service.getRegistration();
  // A failed probe must not re-register an old build over a pending upgrade.
  let website: Deployment;
  try {
    website = await latestDeploymentVersion();
  } catch (error) {
    if (existing?.waiting) announceUpdate(existing.waiting, manual);
    if (status.phase !== 'ready') report('failed', undefined, '无法读取网站版本，请联网后重试。');
    throw error;
  }
  const { deployedAt } = website;
  const url = new URL(
    '/service-worker.js?v=' + encodeURIComponent(deployedAt),
    window.location.origin,
  );
  const candidate = existing?.installing ?? existing?.waiting ?? existing?.active;
  if (deployedAt === __DEPLOYED_AT__) report('current', website);
  else if (candidate && candidate === waitingWorker && candidate.scriptURL === url.href)
    report('ready', website);
  else if (status.phase !== 'downloading' || status.website?.deployedAt !== deployedAt)
    report('downloading', website);
  const registration =
    existing && candidate?.scriptURL === url.href ? existing : await registerBuild(url.href);

  if (!watchedRegistrations.has(registration)) {
    watchedRegistrations.add(registration);
    unregisterLegacyReminders(registration);
    registration.addEventListener('updatefound', () => {
      if (registration.installing) watchInstallingWorker(registration.installing);
    });
  }
  if (registration.installing) watchInstallingWorker(registration.installing);
  if (registration.waiting?.scriptURL === url.href) announceUpdate(registration.waiting, manual);
  if (registration.active?.scriptURL === url.href && registration.active.state === 'activated')
    announceUpdate(registration.active, manual);
  return deployedAt !== __DEPLOYED_AT__ || !!registration.waiting;
}

export function checkForUpdate(manual = false) {
  checking ??= inspectDeployment(manual)
    .catch((error) => {
      if (status.phase !== 'ready' && status.phase !== 'failed') {
        report('failed', status.website, '无法启动更新服务，请检查浏览器权限和网络后重试。');
      }
      throw error;
    })
    .finally(() => {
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

  navigator.serviceWorker.addEventListener('message', handleProgress);
  // Run optional downloads only after the worker is active, including on first install.
  void navigator.serviceWorker.ready
    ?.then(({ active }) => {
      if (active && new URL(active.scriptURL).searchParams.get('v') === __DEPLOYED_AT__)
        active.postMessage({ type: 'CACHE_EXTRAS' });
    })
    .catch(() => {});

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
