import { isStandalone } from './standalone';

// A short-lived checkpoint survives WebKit discarding the entire browsing session.
// Do not copy search strings, document IDs, editor content or attachments to localStorage.
const key = 'life-manual:resume-page';
const prefix = 'life-manual-view:';
const paths = new Set([
  '/',
  '/camera',
  '/records?type=recipe',
  '/records?type=note',
  '/records?type=document',
]);
const photoKeys = ['photo:view', 'photo:filters', 'photo:batch', 'photo:limit'];
const libraryKeys = ['library:limits', 'library:sorts', 'library:scope'];
const keysFor = (path: string) => (path === '/camera' ? photoKeys : libraryKeys);
export function forgetResume() {
  try {
    localStorage.removeItem(key);
  } catch {
    /* Session storage can still work. */
  }
}
export function checkpointPage(path: string, top: number) {
  if (!isStandalone()) return;
  try {
    if (!paths.has(path)) return forgetResume();
    const values: Record<string, string> = {};
    for (const name of keysFor(path)) {
      const saved = sessionStorage.getItem(prefix + name);
      if (saved !== null) values[name] = saved;
    }
    const hasQuery =
      path === '/camera'
        ? sessionStorage.getItem(prefix + 'photo:text')
        : sessionStorage.getItem(prefix + 'library:queries');
    const safeTop = hasQuery && hasQuery !== '""' && hasQuery !== '{}' ? 0 : top;
    localStorage.setItem(key, JSON.stringify({ path, top: safeTop, at: Date.now(), values }));
  } catch {
    /* Best effort only. */
  }
}
export function resumeStandalonePage() {
  if (!isStandalone() || location.hash || location.search) return;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return;
    forgetResume();
    const { path, top, at, values } = JSON.parse(raw);
    if (
      !paths.has(path) ||
      !Number.isFinite(at) ||
      at > Date.now() ||
      Date.now() - at > 30 * 60 * 1000
    )
      return;
    for (const name of keysFor(path)) {
      if (typeof values?.[name] === 'string' && !sessionStorage.getItem(prefix + name))
        sessionStorage.setItem(prefix + name, values[name]);
    }
    const position = prefix + 'scroll:' + path;
    if (Number.isFinite(top) && top >= 0 && !sessionStorage.getItem(position))
      sessionStorage.setItem(position, String(top));
    if (path !== '/') history.replaceState(history.state, '', '#' + path);
  } catch {
    /* Open the regular home page if a checkpoint is invalid. */
  }
}
