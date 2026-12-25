import type { Entry } from './vault';

export type Bookmark = {
  id: string;
  url: string;
  title: string;
  category: string;
  notes: string;
  pinned: boolean;
};

export const bookmarkCategories = ['工具', '学习', '娱乐', '生活'];

export function normalizeBookmarkUrl(input: string) {
  const text = input.trim();
  if (!text || /[\u0000-\u001f\\]/.test(text) || /^[/?#]/.test(text)) return;
  const explicit = /^https?:\/\//i.test(text);
  if (
    !explicit &&
    !/^(?:[^\s/:?#]+\.[^\s/:?#]+|localhost|\[[\da-f:]+\])(?::\d+)?(?:[/?#]|$)/i.test(text)
  )
    return;
  try {
    const url = new URL(explicit ? text : 'https://' + text);
    if (url.username || url.password || !url.hostname || url.href.length > 8192) return;
    return url.href;
  } catch {
    return;
  }
}

// Only compare parsed hosts. A lookalike suffix, query parameter or note is not a match.
export function matchesBookmarkHost(host: string, entryUrl: string) {
  const href = normalizeBookmarkUrl(entryUrl);
  return !!href && new URL(href).host === host;
}

// Scope overrides to one bookmark and its host, even when two bookmarks share a login.
export function bookmarkMatch(bookmark: Bookmark, entry: Entry) {
  const host = new URL(bookmark.url).host;
  const override = entry.bookmarkLinks?.find(
    (link) => link.id === bookmark.id && link.host === host,
  );
  if (override) return override.linked ? '手动关联' : null;
  return matchesBookmarkHost(host, entry.url) ? '自动匹配' : null;
}

export function setBookmarkMatch(bookmark: Bookmark, entry: Entry, linked: boolean): Entry {
  const host = new URL(bookmark.url).host;
  const links = entry.bookmarkLinks?.filter((link) => link.id !== bookmark.id) ?? [];
  links.push({ id: bookmark.id, host, linked });
  return { ...entry, bookmarkLinks: links };
}

// Don't send saved links, search terms or notes to an icon lookup service.
export function bookmarkIcon(url: URL) {
  const host = url.hostname;
  if (
    url.protocol !== 'https:' ||
    url.port ||
    !host.includes('.') ||
    /(?:\.local|\.internal|\.localhost|\.lan|\.home\.arpa|\.\d+)$/i.test(host)
  )
    return;
  return url.origin + '/favicon.ico';
}

export function parseBookmarks(value: unknown): Bookmark[] {
  if (!Array.isArray(value)) throw new Error('网址收藏格式无效');
  const ids = new Set<string>();
  const urls = new Set<string>();
  return value.map((item) => {
    if (
      !item ||
      typeof item.url !== 'string' ||
      typeof item.id !== 'string' ||
      !item.id ||
      typeof item.title !== 'string' ||
      !item.title.trim() ||
      item.title.length > 255 ||
      typeof item.category !== 'string' ||
      !item.category.trim() ||
      item.category.trim() === '全部' ||
      item.category.length > 30 ||
      typeof item.notes !== 'string' ||
      item.notes.length > 2000 ||
      typeof item.pinned !== 'boolean'
    )
      throw new Error('网址收藏格式无效');
    const url = normalizeBookmarkUrl(item.url);
    if (!url || ids.has(item.id) || urls.has(url)) throw new Error('收藏的网址无效或重复');
    ids.add(item.id);
    urls.add(url);
    const { id, title, category, notes, pinned } = item;
    return { id, url, title, category, notes, pinned };
  });
}

export function newBookmarks(local: Bookmark[], incoming: Bookmark[]) {
  const ids = new Set(local.map((item) => item.id));
  const urls = new Set(local.map((item) => item.url));
  return incoming.filter((item) => !ids.has(item.id) && !urls.has(item.url));
}

export function filterBookmarks(items: Bookmark[], category: string, query: string) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    if (category && item.category !== category) return false;
    if (!terms.length) return true;
    let haystack = [item.title, item.url, item.category, item.notes].join(' ').toLowerCase();
    if (item.url.includes('%')) {
      try {
        haystack += ' ' + decodeURI(item.url).toLowerCase();
      } catch {
        // A URL with a literal percent sign is still searchable as entered.
      }
    }
    return terms.every((term) => haystack.includes(term));
  });
}
