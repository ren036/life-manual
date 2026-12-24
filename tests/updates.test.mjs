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
    fetch: async () => {
      result.checks++;
      if (result.failed) throw Error('offline');
      return Response.json({ deployedAt: result.deployedAt });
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
      }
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
