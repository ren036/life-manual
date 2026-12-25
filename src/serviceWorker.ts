type ApplyUpdate = () => void;
type UpdateListener = (applyUpdate: ApplyUpdate) => void;

const updateListeners = new Set<UpdateListener>();
let waitingWorker: ServiceWorker | null = null;
let updateRequested = false;
const watchedWorkers = new WeakSet<ServiceWorker>();
const watchedRegistrations = new WeakSet<ServiceWorkerRegistration>();
let checking: Promise<boolean> | undefined;
let preparing: string | undefined;
const retryDelays = [5000, 15000, 45000];
let retries = 0;
let retryTimer: number | undefined;

interface Deployment {
  deployedAt: string;
  version?: string;
  commit?: string;
  requestMs?: number;
}
type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'current'
  | 'available'
  | 'downloading'
  | 'retrying'
  | 'ready'
  | 'applying'
  | 'failed';
type Progress = {
  done: number;
  total: number;
  percent: number;
  reused: number;
  bytes: number;
  size: number;
  speed: number;
  active: string[];
  updatedAt: number;
};
type UpdateStatus = {
  phase: UpdatePhase;
  website?: Deployment;
  error?: string;
  progress?: Progress;
  fileRetries?: number;
  retryFile?: string;
  round?: number;
  retryAt?: number;
  shell?: boolean;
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
function preparingUpdate() {
  return status.phase === 'available' || status.phase === 'downloading';
}

function retryLater(error: string) {
  const delay = retryDelays[retries];
  if (!delay) {
    report('failed', status.website, error, status.progress);
    return;
  }
  retries++;
  report('retrying', status.website, error, status.progress, Date.now() + delay);
  retryTimer = window.setTimeout(() => {
    if (document.hidden || !navigator.onLine) return; // Resume on visibilitychange or online.
    void checkForUpdate().catch(() => undefined);
  }, delay);
}

function report(
  phase: UpdatePhase,
  website?: Deployment,
  error?: string,
  progress?: Progress,
  retryAt?: number,
) {
  window.clearTimeout(progressTimeout);
  window.clearTimeout(retryTimer);
  const round = retries;
  if (phase === 'ready' || phase === 'current') retries = 0;
  const continuing =
    website?.deployedAt === status.website?.deployedAt &&
    !['checking', 'current', 'available'].includes(phase);
  status = {
    phase,
    website,
    error,
    progress,
    retryAt,
    round,
    fileRetries: continuing ? status.fileRetries : 0,
    retryFile: continuing ? status.retryFile : undefined,
    shell: continuing && !progress && status.shell,
  };
  if (preparingUpdate() || phase === 'applying') {
    progressTimeout = window.setTimeout(
      () => {
        updateRequested = false;
        if (phase === 'applying') report('failed', website, '切换版本超时，请重新检查。');
        else retryLater('下载时间过长，请检查网络后重试。');
      },
      phase === 'applying' ? 15000 : 60000,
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
    !preparingUpdate() ||
    data.version !== status.website?.deployedAt
  )
    return;
  if (data.reason && Object.hasOwn(updateErrors, data.reason)) {
    const error = updateErrors[data.reason as keyof typeof updateErrors];
    if (data.reason === 'storage') report('failed', status.website, error, status.progress);
    else retryLater(error);
    return;
  }
  const { done, total, bytes = 0, size = 0, reused = 0, speed = 0, fileRetries = 0 } = data;
  const previous = status.progress;
  const asset = (path: unknown): path is string =>
    typeof path === 'string' && path.startsWith('/assets/');
  // A retry or a filename change alone must not extend the idle timeout.
  if (
    Number.isSafeInteger(fileRetries) &&
    fileRetries >= 0 &&
    (fileRetries > (status.fileRetries ?? 0) || (data.shell && !previous && !status.shell))
  ) {
    status = {
      ...status,
      shell: !!data.shell && !previous,
      fileRetries: Math.max(fileRetries, status.fileRetries ?? 0),
      retryFile: asset(data.retryFile) ? data.retryFile : undefined,
    };
    subscribers.forEach((listener) => listener());
  }
  if (
    Number.isInteger(done) &&
    Number.isInteger(total) &&
    total > 0 &&
    done <= total &&
    done >= 0 &&
    Number.isSafeInteger(size) &&
    size >= 0 &&
    Number.isSafeInteger(bytes) &&
    bytes >= 0 &&
    (!size || bytes <= size) &&
    Number.isInteger(reused) &&
    reused >= 0 &&
    reused <= done &&
    (!previous ||
      (total === previous.total &&
        size === previous.size &&
        done >= previous.done &&
        bytes >= previous.bytes &&
        (done > previous.done || bytes > previous.bytes)))
  ) {
    const fraction = size > 0 ? bytes / size : done / total;
    const percent = Math.min(100, Math.floor(fraction * 100));
    const active = Array.isArray(data.active) ? data.active.filter(asset).slice(0, 6) : [];
    report('downloading', status.website, undefined, {
      done,
      total,
      percent,
      reused,
      bytes,
      size,
      active,
      speed: Number.isFinite(speed) && speed > 0 ? speed : 0,
      updatedAt: Date.now(),
    });
  }
}

export function applyWaitingUpdate() {
  if (!waitingWorker || status.phase !== 'ready') return;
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
  if (
    !build ||
    build === __DEPLOYED_AT__ ||
    (!manual && worker === waitingWorker && status.phase === 'ready')
  )
    return;
  if (preparingUpdate() && status.website?.deployedAt !== build) return;
  waitingWorker = worker;
  const same = status.website?.deployedAt === build;
  report(
    'ready',
    same ? status.website : { deployedAt: build },
    undefined,
    same && status.progress?.percent === 100 ? status.progress : undefined,
  );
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
      preparingUpdate() &&
      new URL(worker.scriptURL).searchParams.get('v') === status.website?.deployedAt
    ) {
      retryLater('新版资源安装失败，请检查网络和可用空间后重试。');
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

async function latestDeploymentVersion(timeoutMs: number): Promise<Deployment> {
  const controller = new AbortController();
  const started = Date.now();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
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
      requestMs: Math.max(0, Date.now() - started),
      version: typeof value.version === 'string' ? value.version : undefined,
      commit: typeof value.commit === 'string' ? value.commit.slice(0, 7) : undefined,
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

async function findOrRegister(url: string) {
  const service = navigator.serviceWorker;
  const existing = await service.getRegistration();
  const candidate = existing?.installing ?? existing?.waiting ?? existing?.active;
  if (existing && candidate?.scriptURL === url && candidate.state !== 'redundant') return existing;
  if (status.website?.deployedAt !== new URL(url).searchParams.get('v')) return;
  return service.register(url, { updateViaCache: 'none' });
}

async function prepareBuild(deployedAt: string, manual: boolean) {
  if (preparing === deployedAt) return;
  preparing = deployedAt;
  const url = new URL(
    '/service-worker.js?v=' + encodeURIComponent(deployedAt),
    window.location.origin,
  );
  let timeout: number | undefined;
  try {
    const registration = await Promise.race([
      findOrRegister(url.href),
      new Promise<never>((_, reject) => {
        timeout = window.setTimeout(() => reject(Error('注册更新服务超时')), 30000);
      }),
    ]);
    if (!registration || status.website?.deployedAt !== deployedAt) return;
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
  } catch {
    if (status.website?.deployedAt === deployedAt && preparingUpdate())
      retryLater('暂时无法启动更新服务，请检查网络后重试。');
  } finally {
    window.clearTimeout(timeout);
    if (preparing === deployedAt) preparing = undefined;
  }
}

async function inspectDeployment(manual: boolean) {
  if (manual) retries = 0;
  if (status.phase === 'applying') return true;
  if (!preparingUpdate() && status.phase !== 'ready' && (manual || status.phase === 'idle'))
    report('checking', status.website);
  let website: Deployment;
  try {
    // The foreground check is brief. Give slow connections longer on background retries.
    website = await latestDeploymentVersion(!manual && retries > 0 ? 15000 : 5000);
  } catch (error) {
    // A failed probe must not cancel a download or hide a ready update.
    if (!preparingUpdate() && status.phase !== 'ready') {
      retryLater('无法读取网站版本，请联网后重试。');
      void navigator.serviceWorker
        .getRegistration()
        .then((registration) => {
          if (registration?.waiting && (status.phase === 'retrying' || status.phase === 'failed'))
            announceUpdate(registration.waiting, manual);
        })
        .catch(() => {});
    }
    throw error;
  }
  const { deployedAt } = website;
  const changed = deployedAt !== __DEPLOYED_AT__;
  if (!changed) {
    if (preparingUpdate() || status.phase === 'ready') return true;
    report('current', website);
  } else if (
    status.website?.deployedAt !== deployedAt ||
    (!preparingUpdate() && status.phase !== 'ready')
  ) {
    report('available', website);
  }
  // The check button only waits for version.json, never for worker startup or installation.
  void prepareBuild(deployedAt, manual);
  return changed;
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
