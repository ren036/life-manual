import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { planRelease, prependEntry } from './release-plan.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const files = ['package.json', 'package-lock.json', 'CHANGELOG.md'];
const json = (data) => JSON.stringify(data, null, 2) + '\n';
const run = (name) =>
  execFileSync(process.execPath, [process.env.npm_execpath, 'run', name], { stdio: 'inherit' });

function main() {
  const args = process.argv.slice(2);
  const preview = args.includes('--dry-run');
  const resume = args.includes('--resume');
  const bumps = args.filter((a) => !['--dry-run', '--resume'].includes(a));
  if (bumps.length > 1 || (resume && bumps.length) || !process.env.npm_execpath)
    throw Error('请用 npm run release [-- patch|minor|major|--resume]');

  if (!preview) {
    if (git('branch', '--show-current') !== 'main') throw Error('请从 main 分支发布');
    if (git('status', '--porcelain')) throw Error('请先提交工作区改动');
    git('fetch', '--tags', 'origin', 'main');
    if (git('rev-list', '--count', 'HEAD..FETCH_HEAD') !== '0')
      throw Error('远端 main 已有新提交，请先同步');
  }
  const pkg = JSON.parse(read(files[0]));
  const lock = JSON.parse(read(files[1]));
  const log = read(files[2]);
  if (
    lock.version !== pkg.version ||
    lock.packages[''].version !== pkg.version ||
    /^## v(\d+\.\d+\.\d+) · /m.exec(log)?.[1] !== pkg.version
  )
    throw Error('应用版本、锁文件与更新日志不一致');

  const base = 'v' + pkg.version;
  const latest = git('tag', '--list', 'v*', '--merged', 'HEAD', '--sort=-version:refname')
    .split('\n')
    .find((tag) => /^v\d+\.\d+\.\d+$/.test(tag));
  const head = git('rev-parse', 'HEAD');
  if (resume) {
    if (git('log', '-1', '--format=%s') !== 'chore(release): ' + base)
      throw Error('仅可在对应的发布提交上继续');
  } else {
    if (latest !== base) throw Error('缺少匹配的版本标签，请检查标签或用 --resume 继续发布');
    // NUL separates the subject and body even for multi-line commit messages.
    const history = git('log', '--no-merges', '--format=%s%x00%b%x00', base + '..HEAD');
    const fields = history.split('\0');
    const commits = [];
    for (let i = 0; i + 1 < fields.length; i += 2)
      commits.push({ subject: fields[i].trim(), body: fields[i + 1] });
    const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());
    const plan = planRelease(pkg.version, commits, date, bumps[0]);
    if (!plan) {
      console.log(base + ' 后没有新的提交，跳过发布。');
      return;
    }
    console.log(plan.entry);
    pkg.version = lock.version = lock.packages[''].version = plan.version;
    if (git('tag', '--list', 'v' + plan.version)) throw Error('目标版本标签已存在');
    if (preview) return;
    const contents = [json(pkg), json(lock), prependEntry(log, plan.entry)];
    files.forEach((path, i) => writeFileSync(path, contents[i]));
    git('commit', '--only', '-m', 'chore(release): v' + pkg.version, '--', ...files);
  }
  const tag = 'v' + pkg.version;
  const exists = git('tag', '--list', tag);
  if (exists && git('rev-parse', 'refs/tags/' + tag + '^{commit}') !== head)
    throw Error('标签指向其他提交，已停止');
  if (preview) return;
  const release = git('rev-parse', 'HEAD');
  try {
    run('test');
    run('build');
    if (git('rev-parse', 'HEAD') !== release || git('status', '--porcelain'))
      throw Error('验证期间项目发生变化');
    if (!exists) git('tag', '-a', tag, '-m', '生活手册 ' + tag, release);
    // Publish both refs or neither. Never replace an existing tag or force-push.
    git('push', '--atomic', 'origin', release + ':refs/heads/main', 'refs/tags/' + tag);
    console.log('已发布 ' + tag + ' · ' + release.slice(0, 7));
  } catch (error) {
    console.error('发布提交已保留。排除故障后可运行 npm run release -- --resume。');
    throw error;
  }
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
