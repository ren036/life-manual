const levels = ['patch', 'minor', 'major'];

function change({ subject, body = '' }) {
  const conventional = /^([a-z]+)(?:\([^)]+\))?(!)?:\s*(.+)$/i.exec(subject);
  const type = conventional?.[1].toLowerCase();
  const text = (conventional?.[3] || subject).trim().replace(/[\r\n]+/g, ' ');
  if (
    conventional?.[2] ||
    /^BREAKING[ -]CHANGE:/m.test(body) ||
    /^(不兼容变更|破坏性变更)/.test(subject)
  )
    return { level: 2, line: '重要变更 · ' + text };
  if (type === 'feat' || /^(新增|添加|新功能)/.test(subject))
    return { level: 1, line: '新增 · ' + text };
  if (type === 'fix' || /^(修复|修正)/.test(subject)) return { level: 0, line: '修复 · ' + text };
  if (['perf', 'refactor', 'style'].includes(type) || /^(优化|改进)/.test(subject))
    return { level: 0, line: '优化 · ' + text };
  return { level: 0, line: text };
}

export function planRelease(current, commits, date, override) {
  if (!/^\d+\.\d+\.\d+$/.test(current)) throw Error('应用版本应为三段数字');
  if (override && !levels.includes(override)) throw Error('仅支持 patch、minor 或 major');
  if (!commits.length) return null;
  const changes = commits.map(change).sort((a, b) => b.level - a.level);
  const level = override ? levels.indexOf(override) : changes[0].level;
  const parts = current.split('.').map(Number);
  parts[2 - level]++;
  parts.fill(0, 3 - level);
  const version = parts.join('.');
  const lines = [...new Set(changes.map(({ line }) => '- ' + line))];
  const entry = '## v' + version + ' · ' + date + '\n\n' + lines.join('\n');
  return { version, entry };
}

export function prependEntry(log, entry) {
  const start = log.indexOf('## v');
  if (start < 0) throw Error('无法识别更新日志');
  return log.slice(0, start) + entry + '\n\n' + log.slice(start);
}
