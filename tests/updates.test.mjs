import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/serviceWorker.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source.replace('import.meta.env.DEV', 'false'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const settle = () => new Promise((resolve) => setImmediate(resolve));
const fire = (target, name, options = {}) =>
  target.dispatchEvent(Object.assign(new Event(name), options));

function simulate() {
  const result = {
    checks: 0,
    prompts: 0,
    reloads: 0,
    registrations: 0,
    requests: 0,
    deployedAt: 'old',
  };
  const origin = 'https://example.test';
  const worker = (v, state) =>
    Object.assign(new EventTarget(), {
      scriptURL: origin + '/service-worker.js?v=' + v,
      state,
      postMessage(data) {
        if (data.type === 'SKIP_WAITING') result.requests++;
      },
    });
  const reg = Object.assign(new EventTarget(), { active: worker('old', 'activated') });
  const service = Object.assign(new EventTarget(), {
    controller: reg.active,
    getRegistration: async () => reg,
    async register(url) {
      result.registrations++;
      reg.installing = worker(new URL(url).searchParams.get('v'), 'installing');
      return reg;
    },
  });
  const timers = new Map();
  let now = 20000;
  const window = Object.assign(new EventTarget(), {
    location: {
      origin,
      reload() {
        result.reloads++;
      },
    },
    setTimeout(fn, ms) {
      timers.set(fn, ms);
      return fn;
    },
    clearTimeout(fn) {
      timers.delete(fn);
    },
  });
  const document = Object.assign(new EventTarget(), { hidden: false });
  const navigator = { serviceWorker: service, onLine: true };
  const api = {};
  runInNewContext(js, {
    exports: api,
    window,
    document,
    navigator,
    URL,
    AbortController,
    Date: { now: () => now },
    __DEPLOYED_AT__: 'old',
    fetch: async (_, { signal }) => {
      result.checks++;
      if (result.slow)
        return new Promise((_, reject) =>
          signal.addEventListener('abort', () => reject(Error('timeout'))),
        );
      if (result.failed) throw Error('offline');
      return Response.json({
        deployedAt: result.deployedAt,
        version: result.version,
        commit: result.commit,
      });
    },
  });
  api.onAppUpdateAvailable((apply) => {
    result.prompts++;
    result.apply = apply;
  });
  api.registerServiceWorker();
  function tick(ms) {
    now += ms;
    for (const [fn, delay] of [...timers])
      if (delay <= ms) {
        timers.delete(fn);
        fn();
      } else timers.set(fn, delay - ms);
  }
  return { result, reg, service, window, document, navigator, api, tick, worker };
}

test('前台定时检查，后台和断网暂停，恢复及页面缓存返回时重新检查', async () => {
  const { result, document, window, navigator, tick } = simulate();
  await settle();
  assert.equal(result.checks, 1);
  tick(300000);
  await settle();
  assert.equal(result.checks, 2);
  document.hidden = true;
  fire(document, 'visibilitychange');
  tick(300000);
  await settle();
  assert.equal(result.checks, 2);
  document.hidden = false;
  fire(document, 'visibilitychange');
  fire(window, 'focus');
  await settle();
  assert.equal(result.checks, 3);
  navigator.onLine = false;
  fire(window, 'offline');
  tick(300000);
  await settle();
  assert.equal(result.checks, 3);
  navigator.onLine = true;
  fire(window, 'online');
  await settle();
  assert.equal(result.checks, 4);
  fire(window, 'pageshow', { persisted: true });
  await settle();
  assert.equal(result.checks, 5);
  tick(12000);
  fire(window, 'focus');
  await settle();
  assert.equal(result.checks, 6);
  assert.equal(result.registrations, 0);
  assert.equal(result.prompts, 0);
});

test('重叠检查只请求一次，安装完成再提示，用户同意后才刷新', async () => {
  const { result, reg, service, window, api, tick } = simulate();
  await settle();
  result.deployedAt = 'new';
  fire(window, 'online');
  fire(window, 'pageshow', { persisted: true });
  assert.equal(await api.checkForUpdate(true), true);
  await settle();
  assert.equal(result.checks, 2);
  assert.equal(result.prompts, 0);
  reg.waiting = reg.installing;
  reg.installing = null;
  reg.waiting.state = 'installed';
  fire(reg.waiting, 'statechange');
  assert.equal(result.prompts, 1);
  tick(300000);
  await settle();
  assert.equal(result.prompts, 1);
  assert.equal(result.registrations, 1);
  await api.checkForUpdate(true);
  await settle();
  assert.equal(result.prompts, 2);
  assert.equal(result.reloads, 0);
  result.apply();
  assert.equal(result.requests, 1);
  service.controller = reg.waiting;
  fire(service, 'controllerchange');
  assert.equal(result.reloads, 1);
});

test('其他窗口激活新版时，旧页面提示刷新，保留未保存的输入', async () => {
  const { service, result, worker } = simulate();
  await settle();
  service.controller = worker('new', 'activated');
  fire(service, 'controllerchange');
  assert.equal(result.prompts, 1);
  assert.equal(result.reloads, 0);
  result.apply();
  assert.equal(result.reloads, 1);
  assert.equal(result.requests, 0);
});

test('版本请求失败不会用旧版本覆盖已就绪的更新，可再次手动检查', async () => {
  const { result, reg, worker, api } = simulate();
  await settle();
  result.failed = true;
  reg.waiting = worker('new', 'installed');
  await assert.rejects(api.checkForUpdate(true));
  assert.equal(result.prompts, 1);
  assert.equal(result.registrations, 0);
  result.failed = false;
  result.deployedAt = 'new';
  assert.equal(await api.checkForUpdate(true), true);
});

test('设置页区分检查、发现、下载和就绪，校验完成后才能刷新', async () => {
  const { result, reg, service, api } = simulate();
  await settle();
  assert.equal(api.getUpdateStatus().phase, 'current');
  Object.assign(result, { deployedAt: 'new', version: '1.0.2', commit: '12345678' });
  const phases = [];
  const unsubscribe = api.subscribeToUpdates(() => phases.push(api.getUpdateStatus().phase));
  await api.checkForUpdate(true);
  const { website } = api.getUpdateStatus();
  assert.equal(website.version, '1.0.2');
  assert.equal(website.commit, '1234567');
  await settle();
  fire(service, 'message', {
    data: {
      type: 'UPDATE_PROGRESS',
      version: 'new',
      done: 3,
      total: 5,
      reused: 3,
      bytes: 120,
      size: 400,
    },
  });
  assert.equal(api.getUpdateStatus().progress.percent, 30);
  assert.equal(api.getUpdateStatus().progress.reused, 3);
  api.applyWaitingUpdate();
  assert.equal(result.requests, 0);
  reg.waiting = reg.installing;
  reg.installing = null;
  reg.waiting.state = 'installed';
  fire(reg.waiting, 'statechange');
  api.applyWaitingUpdate();
  assert.deepEqual(phases, ['checking', 'available', 'downloading', 'ready', 'applying']);
  assert.equal(result.requests, 1);
  unsubscribe();
});

test('手动检查区分联网失败、安装失败和下载超时，并能重新检查', async () => {
  const { result, reg, api, tick } = simulate();
  await settle();
  result.failed = true;
  await assert.rejects(api.checkForUpdate(true));
  assert.match(api.getUpdateStatus().error, /网站版本/);
  result.failed = false;
  result.deployedAt = 'new';
  await api.checkForUpdate(true);
  await settle();
  reg.installing.state = 'redundant';
  fire(reg.installing, 'statechange');
  assert.match(api.getUpdateStatus().error, /安装失败/);
  reg.installing = null;
  await api.checkForUpdate(true);
  await settle();
  tick(60000);
  assert.match(api.getUpdateStatus().error, /下载时间/);
  assert.equal(result.reloads, 0);
});

test('下载进度延长等待时间，重复通知和其他构建的消息不能重置超时', async () => {
  const { result, service, api, tick } = simulate();
  await settle();
  result.deployedAt = 'new';
  await api.checkForUpdate(true);
  await settle();
  const progress = (done, version = 'new') =>
    fire(service, 'message', { data: { type: 'UPDATE_PROGRESS', version, done, total: 5 } });
  tick(40000);
  progress(2);
  tick(40000);
  assert.equal(api.getUpdateStatus().phase, 'downloading');
  assert.equal(api.getUpdateStatus().progress.done, 2);
  assert.equal(api.getUpdateStatus().progress.percent, 40);
  progress(2);
  progress(3, 'other');
  tick(20000);
  assert.equal(api.getUpdateStatus().phase, 'retrying');
  assert.equal(result.reloads, 0);
});

test('安装失败的详细原因不会被通用提示覆盖，可重新检查', async () => {
  const { result, service, reg, api } = simulate();
  await settle();
  result.deployedAt = 'new';
  await api.checkForUpdate(true);
  await settle();
  fire(service, 'message', {
    data: { type: 'UPDATE_PROGRESS', version: 'new', reason: 'storage' },
  });
  reg.installing.state = 'redundant';
  fire(reg.installing, 'statechange');
  assert.match(api.getUpdateStatus().error, /设备可用空间不足/);
  reg.installing = null;
  await api.checkForUpdate(true);
  assert.equal(api.getUpdateStatus().phase, 'available');
});

test('更新服务注册无响应也会先返回版本号，后台超时后自动重试', async () => {
  const { result, service, api, tick } = simulate();
  await settle();
  result.deployedAt = 'new';
  const register = service.register;
  service.register = () => new Promise(() => {});
  assert.equal(await api.checkForUpdate(true), true);
  assert.equal(api.getUpdateStatus().phase, 'available');
  await settle();
  tick(30000);
  await settle();
  assert.equal(api.getUpdateStatus().phase, 'retrying');
  service.register = register;
  tick(5000);
  await settle();
  assert.equal(result.registrations, 1);
});

test('版本请求 5 秒无响应就停止等待，退避重试有上限，可手动恢复', async () => {
  const { result, api, tick } = simulate();
  await settle();
  result.slow = true;
  const check = api.checkForUpdate(true);
  assert.equal(api.getUpdateStatus().phase, 'checking');
  tick(5000);
  await assert.rejects(check, /timeout/);
  result.slow = false;
  result.failed = true;
  for (const delay of [5000, 15000, 45000]) {
    const checks = result.checks;
    assert.equal(api.getUpdateStatus().phase, 'retrying');
    tick(delay - 1);
    assert.equal(result.checks, checks);
    tick(1);
    await settle();
    assert.equal(result.checks, checks + 1);
  }
  assert.equal(api.getUpdateStatus().phase, 'failed');
  result.failed = false;
  await api.checkForUpdate(true);
  assert.equal(api.getUpdateStatus().phase, 'current');
});

test('同一文件持续接收数据时延长等待，旧进度和版本探测失败不覆盖正在下载的更新', async () => {
  const { result, service, api, tick } = simulate();
  await settle();
  result.deployedAt = 'new';
  await api.checkForUpdate(true);
  await settle();
  const progress = (bytes) =>
    fire(service, 'message', {
      data: { type: 'UPDATE_PROGRESS', version: 'new', done: 1, total: 2, bytes, size: 100 },
    });
  progress(40);
  tick(40000);
  progress(65);
  progress(20);
  tick(40000);
  result.failed = true;
  await assert.rejects(api.checkForUpdate());
  assert.equal(api.getUpdateStatus().phase, 'downloading');
  assert.equal(api.getUpdateStatus().progress.percent, 65);
});

test('自动重试允许慢网多等十秒，检查按钮保持可用，恢复联网后续查', async () => {
  const { result, api, tick, window, navigator } = simulate();
  await settle();
  result.failed = true;
  await assert.rejects(api.checkForUpdate(true));
  result.failed = false;
  result.slow = true;
  tick(5000);
  await settle();
  tick(5000);
  await settle();
  assert.equal(api.getUpdateStatus().phase, 'retrying');
  const checks = result.checks;
  tick(10000);
  await settle();
  navigator.onLine = false;
  fire(window, 'offline');
  tick(15000);
  await settle();
  assert.equal(result.checks, checks);
  result.slow = false;
  navigator.onLine = true;
  fire(window, 'online');
  await settle();
  assert.equal(result.checks, checks + 1);
  assert.equal(api.getUpdateStatus().phase, 'current');
});

test('版本请求耗时与资源进度分开计量，重复和乱序消息不会延长重试等待', async () => {
  const { result, service, api, tick } = simulate();
  await settle();
  result.deployedAt = 'new';
  const request = api.checkForUpdate(true);
  tick(320);
  await request;
  await settle();
  const status = api.getUpdateStatus;
  assert.equal(status().website.requestMs, 320);
  const progress = (values) =>
    fire(service, 'message', {
      data: { type: 'UPDATE_PROGRESS', version: 'new', ...values },
    });
  progress({ shell: true, fileRetries: 1 });
  assert.equal(status().shell, true);
  const sample = {
    done: 2,
    total: 5,
    reused: 2,
    bytes: 300,
    size: 900,
    active: ['/assets/a.js', '/assets/b.js'],
    speed: 150,
  };
  progress(sample);
  assert.equal(status().progress.speed, 150);
  assert.equal(status().progress.size - status().progress.bytes, 600);
  assert.equal(status().progress.active.join(','), '/assets/a.js,/assets/b.js');
  assert.equal(status().progress.percent, 33);
  tick(45000);
  progress({ ...sample, done: 3, bytes: 40 });
  progress({ ...sample, fileRetries: 2, retryFile: '/assets/a.js' });
  assert.equal(status().progress.bytes, 300);
  assert.equal(status().fileRetries, 2);
  assert.equal(status().retryFile, '/assets/a.js');
  tick(15000);
  assert.equal(status().phase, 'retrying');
  assert.equal(status().round, 1);
  assert.equal(status().retryAt, 20000 + 320 + 60000 + 5000);
  tick(5000);
  await settle();
  assert.equal(status().phase, 'available');
  assert.equal(status().progress, undefined);
  assert.equal(status().round, 1);
  assert.equal(status().fileRetries, 0);
  progress({ done: 5, total: 5, bytes: 0, size: 0, reused: 5 });
  assert.equal(status().progress.percent, 100);
  assert.equal(status().progress.speed, 0);
});
