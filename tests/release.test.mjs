import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { planRelease, prependEntry } from '../scripts/release-plan.mjs';

const date = '2026-12-24';
const plan = (...subjects) =>
  planRelease(
    '1.3.8',
    subjects.map((subject) => ({ subject })),
    date,
  );

test('正式版本同步到锁文件和界面使用的更新日志', () => {
  const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const { version } = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(version, lock.version);
  assert.equal(version, lock.packages[''].version);
  assert.equal(/^## v(\d+\.\d+\.\d+) · /m.exec(read('CHANGELOG.md'))?.[1], version);
});
test('多个改动合并为一次升级，按最高级别归零低位', () => {
  assert.equal(plan('修复手机输入', 'perf: 缩小图片').version, '1.3.9');
  assert.equal(plan('fix: 修正文字', 'feat(vault): 新增分类').version, '1.4.0');
  assert.equal(plan('新增批量导入').version, '1.4.0');
  assert.equal(plan('feat: 上传', 'refactor(storage)!: 更换数据结构').version, '2.0.0');
  assert.equal(
    planRelease(
      '1.3.8',
      [{ subject: 'fix: 调整', body: '说明\nBREAKING CHANGE: 取消旧接口' }],
      date,
    ).version,
    '2.0.0',
  );
});
test('可指定升级级别，空区间不发布，拒绝错误参数', () => {
  assert.equal(planRelease('1.3.8', [{ subject: '小改动' }], date, 'minor').version, '1.4.0');
  assert.equal(plan(), null);
  assert.throws(() => planRelease('1.0.0', [], date, 'test'));
});
test('日志保留旧版本，新版本置顶并去重，不公开提交正文', () => {
  const { entry } = planRelease(
    '1.0.0',
    [
      { subject: 'fix: 防止误触', body: '内部备注' },
      { subject: 'fix: 防止误触' },
      { subject: 'feat: 新入口' },
    ],
    date,
  );
  assert.equal(entry, '## v1.1.0 · 2026-12-24\n\n- 新增 · 新入口\n- 修复 · 防止误触');
  const old = '## v1.0.0 · 2026-12-23\n\n- 初版\n';
  assert.equal(prependEntry('# 日志\n\n' + old, entry), '# 日志\n\n' + entry + '\n\n' + old);
});
