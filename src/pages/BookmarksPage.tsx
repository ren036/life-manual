import {
  ActionIcon,
  Button,
  Group,
  Input,
  Menu,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { modals } from '@mantine/modals';
import { useTimeout } from '@mantine/hooks';
import {
  BookmarkPlus,
  Copy,
  Globe,
  KeyRound,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  bookmarkCategories,
  bookmarkIcon,
  filterBookmarks,
  normalizeBookmarkUrl,
  type Bookmark,
} from '../bookmarks';
import { EditorFrame } from '../components/EditorSheet';
import { Modal } from '../components/BackLayers';
import { navigateFromLayer, useBackLayer } from '../hooks/useBackLayer';
import { PageHeading } from '../components/PageHeading';
import { rememberPageScroll, usePageState } from '../hooks/usePageState';
import { writeBookmark } from '../storage/database';
import { EditConflict } from '../storage/revisions';
import { errorToast, toast } from '../toast';
import './BookmarksPage.css';

function SiteIcon({ item }: { item: Bookmark }) {
  const [loaded, setLoaded] = useState('');
  const src = bookmarkIcon(new URL(item.url));
  return (
    <span className="site-icon" aria-hidden="true">
      {Array.from(item.title)[0]?.toUpperCase()}
      {src && (
        <img
          key={src}
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          loading="lazy"
          style={{ opacity: loaded === src ? 1 : 0 }}
          onLoad={() => setLoaded(src)}
          onError={() => setLoaded('')}
        />
      )}
    </span>
  );
}

async function copyLink(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    toast('已复制网址');
  } catch {
    modals.open({
      title: '长按复制网址',
      centered: true,
      children: (
        <TextInput
          aria-label="网址"
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
        />
      ),
    });
  }
}

type Props = { items: Bookmark[]; epoch: string | null; refresh: () => Promise<void> };

function PinnedLink({ item, show }: { item: Bookmark; show: () => void }) {
  const origin = useRef({ x: 0, y: 0 });
  const held = useRef(false);
  const press = useTimeout(() => {
    held.current = true;
    show();
  }, 500);
  return (
    <a
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      title={item.url}
      aria-haspopup="dialog"
      onPointerDown={(event) => {
        press.clear();
        held.current = false;
        if (!event.isPrimary || event.button !== 0) return;
        origin.current = { x: event.clientX, y: event.clientY };
        press.start();
      }}
      onPointerMove={(event) => {
        if (Math.hypot(event.clientX - origin.current.x, event.clientY - origin.current.y) > 10)
          press.clear();
      }}
      onPointerCancel={press.clear}
      onPointerUp={press.clear}
      onPointerLeave={press.clear}
      onDragStart={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
          event.preventDefault();
          show();
        }
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        press.clear();
        held.current = true;
        show();
      }}
      onClick={(event) => {
        if (held.current && event.detail) event.preventDefault();
        held.current = false;
      }}
    >
      <SiteIcon item={item} />
      <span>{item.title}</span>
    </a>
  );
}

export function BookmarksPage({ items, epoch, refresh }: Props) {
  const navigate = useNavigate();
  const [query, setQuery] = usePageState('bookmarks:query', '');
  const [category, setCategory] = usePageState('bookmarks:category', '');
  const [editing, setEditing] = useState<Bookmark | null>();
  const [shortcutId, setShortcutId] = useState<string>();
  const shortcut = items.find((entry) => entry.id === shortcutId && entry.pinned);
  const [busy, setBusy] = useState(false);
  const categories = [...new Set(items.map((item) => item.category))].sort((a, b) =>
    a.localeCompare(b, 'zh-CN'),
  );
  const active = categories.includes(category) ? category : '';
  const shown = filterBookmarks(items, active, query);
  const pins = shown.filter((item) => item.pinned);
  function reset() {
    setQuery('');
    setCategory('');
  }
  async function save(previous?: Bookmark, next?: Bookmark) {
    setBusy(true);
    try {
      await writeBookmark(previous, next, epoch);
      await refresh();
    } catch (error) {
      if (error instanceof EditConflict) {
        await refresh();
        throw new Error('收藏已在另一窗口更改，请复制需要保留的内容后重新打开。');
      }
      throw error;
    } finally {
      setBusy(false);
    }
  }
  function remove(item: Bookmark) {
    modals.openConfirmModal({
      centered: true,
      title: '删除网址收藏？',
      children: (
        <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
          将永久删除「{item.title}」及其备注，不进入回收站。
        </Text>
      ),
      labels: { confirm: '删除', cancel: '取消' },
      confirmProps: { color: 'red' },
      onConfirm: () =>
        void save(item)
          .then(() => toast('已删除网址收藏'))
          .catch(() => errorToast('删除失败，请核对最新收藏后重试')),
    });
  }
  const add = () => setEditing(null);
  function openAccounts(item: Bookmark) {
    rememberPageScroll('/bookmarks');
    navigateFromLayer((replace) =>
      navigate('/vault', {
        replace,
        state: { returnTo: '/bookmarks', bookmarkId: item.id },
      }),
    );
  }
  function togglePin(item: Bookmark) {
    void save(item, { ...item, pinned: !item.pinned })
      .then(() => toast(item.pinned ? '已取消置顶' : '已置顶到常用网址'))
      .catch(() => errorToast('置顶状态未更新，请重试'));
  }
  return (
    <section className="bookmarks">
      <PageHeading
        title="网址收藏"
        action={
          <Button leftSection={<Plus size={17} />} onClick={add} disabled={busy}>
            添加网址
          </Button>
        }
      />
      {!items.length ? (
        <div className="bookmarks-empty">
          <img src="/studio/document.webp" alt="" />
          <h2>收藏第一个网址</h2>
          <p>把常用网站置顶，下次打开更方便。</p>
          <Button variant="light" leftSection={<BookmarkPlus size={18} />} onClick={add}>
            收藏网址
          </Button>
        </div>
      ) : (
        <>
          <TextInput
            type="search"
            aria-label="搜索网址收藏"
            placeholder="搜索名称、网址或备注"
            autoComplete="off"
            leftSection={<Search size={17} />}
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            rightSection={
              query ? (
                <Input.ClearButton aria-label="清除搜索" onClick={() => setQuery('')} />
              ) : null
            }
          />
          <div className="bookmark-chips" role="group" aria-label="筛选网址分类">
            {['', ...categories].map((name) => (
              <button
                type="button"
                key={name}
                aria-pressed={active === name}
                onClick={() => setCategory(name)}
              >
                {name || '全部'}
              </button>
            ))}
          </div>
          {!!pins.length && !query.trim() && (
            <section aria-label="常用网址">
              <h2>
                <Pin size={16} />
                常用网址
                <small className="pin-help">长按查看更多操作</small>
              </h2>
              <div className="bookmark-pins">
                {pins.map((item) => (
                  <PinnedLink key={item.id} item={item} show={() => setShortcutId(item.id)} />
                ))}
              </div>
            </section>
          )}
          <h2>
            {query.trim() ? '搜索结果' : active || '全部网址'}
            <small>{shown.length}</small>
          </h2>
          {!shown.length ? (
            <div className="bookmarks-empty">
              <p>没有匹配的网址</p>
              <Button variant="light" onClick={reset}>
                清除搜索和筛选
              </Button>
            </div>
          ) : (
            <ul className="bookmark-list">
              {shown.map((item) => (
                <li key={item.id}>
                  <a href={item.url} target="_blank" rel="noopener noreferrer" title={item.url}>
                    <SiteIcon item={item} />
                    <div>
                      <strong>
                        {item.pinned && <Pin size={13} aria-label="已置顶" />}
                        {item.title}
                      </strong>
                      <small>
                        {new URL(item.url).host} · {item.category}
                      </small>
                      {item.notes && <p>{item.notes}</p>}
                    </div>
                  </a>
                  <ActionIcon
                    variant="subtle"
                    size={44}
                    aria-label={'查看网站账号：' + item.title}
                    title="查看网站账号"
                    onClick={() => openAccounts(item)}
                  >
                    <KeyRound size={19} />
                  </ActionIcon>
                  <Menu position="bottom-end" withinPortal width={168}>
                    <Menu.Target>
                      <ActionIcon
                        variant="subtle"
                        color="gray"
                        size={44}
                        disabled={busy}
                        aria-label={'更多操作：' + item.title}
                      >
                        <MoreHorizontal size={21} />
                      </ActionIcon>
                    </Menu.Target>
                    <Menu.Dropdown>
                      <Menu.Item
                        mih={44}
                        leftSection={item.pinned ? <PinOff size={17} /> : <Pin size={17} />}
                        onClick={() => togglePin(item)}
                      >
                        {item.pinned ? '取消置顶' : '置顶'}
                      </Menu.Item>
                      <Menu.Item
                        mih={44}
                        leftSection={<Copy size={17} />}
                        onClick={() => void copyLink(item.url)}
                      >
                        复制网址
                      </Menu.Item>
                      <Menu.Item
                        mih={44}
                        leftSection={<Pencil size={17} />}
                        onClick={() => setEditing(item)}
                      >
                        编辑
                      </Menu.Item>
                      <Menu.Item
                        mih={44}
                        color="red"
                        leftSection={<Trash2 size={17} />}
                        onClick={() => remove(item)}
                      >
                        删除
                      </Menu.Item>
                    </Menu.Dropdown>
                  </Menu>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {shortcut && (
        <Modal
          opened
          centered
          size="sm"
          title={
            <Text fw={650} lineClamp={2} style={{ overflowWrap: 'anywhere' }}>
              {shortcut.title}
            </Text>
          }
          onClose={() => setShortcutId(undefined)}
          closeButtonProps={{ 'aria-label': '关闭快捷操作' }}
        >
          <Stack gap="xs">
            <Text c="dimmed" size="sm" style={{ overflowWrap: 'anywhere' }}>
              {new URL(shortcut.url).host}
            </Text>
            <Button
              component="a"
              href={shortcut.url}
              target="_blank"
              rel="noopener noreferrer"
              leftSection={<Globe size={17} />}
              onClick={() => setShortcutId(undefined)}
            >
              打开网站
            </Button>
            <Button
              variant="light"
              leftSection={<KeyRound size={17} />}
              onClick={() => openAccounts(shortcut)}
            >
              查看账号密码
            </Button>
            <Button
              variant="default"
              leftSection={<Copy size={17} />}
              onClick={() => {
                setShortcutId(undefined);
                void copyLink(shortcut.url);
              }}
            >
              复制网址
            </Button>
            <Group grow>
              <Button
                variant="default"
                leftSection={<Pencil size={17} />}
                onClick={() => {
                  setShortcutId(undefined);
                  setEditing(shortcut);
                }}
              >
                编辑网址
              </Button>
              <Button
                variant="default"
                leftSection={<PinOff size={17} />}
                onClick={() => {
                  setShortcutId(undefined);
                  togglePin(shortcut);
                }}
              >
                取消置顶
              </Button>
            </Group>
          </Stack>
        </Modal>
      )}
      {editing !== undefined && (
        <BookmarkEditor
          initial={editing}
          category={active}
          categories={categories}
          busy={busy}
          close={() => setEditing(undefined)}
          submit={async (item) => {
            await save(editing ?? undefined, item);
            if (!filterBookmarks([item], active, query).length) reset();
            setEditing(undefined);
            toast(editing ? '网址已更新' : '已收藏网址');
            window.scrollTo(0, 0);
          }}
        />
      )}
    </section>
  );
}

function BookmarkEditor({
  initial,
  category,
  categories,
  busy,
  close,
  submit,
}: {
  initial: Bookmark | null;
  category: string;
  categories: string[];
  busy: boolean;
  close: () => void;
  submit: (item: Bookmark) => Promise<void>;
}) {
  const [url, setUrl] = useState(initial?.url ?? '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [group, setGroup] = useState(initial?.category ?? category);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [pinned, setPinned] = useState(initial?.pinned ?? false);
  const [confirm, setConfirm] = useState(false);
  const dirty =
    url !== (initial?.url ?? '') ||
    title !== (initial?.title ?? '') ||
    group !== (initial?.category ?? category) ||
    notes !== (initial?.notes ?? '') ||
    pinned !== (initial?.pinned ?? false);
  useBackLayer(confirm, () => setConfirm(false));
  const [error, setError] = useState('');
  const href = normalizeBookmarkUrl(url);
  const host = href ? new URL(href).hostname : '';
  async function save() {
    if (!href) return setError('请输入有效的网址，仅支持不含账号密码的 HTTP 或 HTTPS 链接。');
    if (group.trim() === '全部') return setError('请换一个分类名，“全部”用于显示所有网址。');
    try {
      await submit({
        id: initial?.id ?? crypto.randomUUID(),
        url: href,
        title: title.trim() || host,
        category: group.trim() || '未分类',
        notes: notes.trim(),
        pinned,
      });
    } catch (err) {
      setError(
        err instanceof Error && !(err instanceof DOMException)
          ? err.message
          : '未能保存，请检查本机存储后重试。',
      );
    }
  }
  return (
    <EditorFrame
      title={initial ? '编辑网址' : '添加网址'}
      height="720px"
      locked={busy}
      onClose={() => (dirty ? setConfirm(!confirm) : close())}
      closeLabel="关闭网址编辑"
    >
      <form
        className="editor-sheet__form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && !confirm) void save();
        }}
        onChange={() => setError('')}
      >
        <div className="editor-sheet__scroll" inert={busy || confirm}>
          <Stack gap="md" py="xs">
            <TextInput
              required
              label="网址"
              placeholder="粘贴链接或输入域名"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="next"
              leftSection={<Globe size={17} />}
              value={url}
              onChange={(e) => setUrl(e.currentTarget.value)}
            />
            <TextInput
              label="网站名称"
              placeholder={host || '留空使用域名'}
              enterKeyHint="next"
              maxLength={255}
              value={title}
              onChange={(e) => setTitle(e.currentTarget.value)}
            />
            <div>
              <TextInput
                label="分类"
                placeholder="输入自定义分类，或从下方选择"
                maxLength={30}
                enterKeyHint="next"
                value={group}
                onChange={(e) => setGroup(e.currentTarget.value)}
              />
              <div className="bookmark-chips" role="group" aria-label="选择网址分类">
                {[...new Set([...bookmarkCategories, ...categories])].map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={group === name}
                    onClick={() => {
                      setGroup(group === name ? '' : name);
                      setError('');
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
            <Textarea
              label="备注"
              placeholder="这个网站可以做什么？"
              autosize
              minRows={2}
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.currentTarget.value)}
            />
            <Switch
              label="置顶到常用网址"
              checked={pinned}
              onChange={(e) => setPinned(e.currentTarget.checked)}
            />
            <Text size="xs" c="dimmed">
              网址和备注保存在本机并随全量备份导出，未加密。请勿填写密码。
            </Text>
          </Stack>
        </div>
        <Stack className="editor-sheet__footer" gap={6}>
          {error && (
            <Text role="alert" c="red" size="sm">
              {error}
            </Text>
          )}
          {confirm ? (
            <>
              <Text role="alert" size="sm">
                放弃未保存的网址和备注？
              </Text>
              <Group grow>
                <Button type="button" color="red" variant="light" onClick={close}>
                  放弃修改
                </Button>
                <Button type="button" onClick={() => setConfirm(false)}>
                  继续编辑
                </Button>
              </Group>
            </>
          ) : (
            <Button type="submit" fullWidth loading={busy} disabled={!url.trim()}>
              {initial ? '保存修改' : '保存网址'}
            </Button>
          )}
        </Stack>
      </form>
    </EditorFrame>
  );
}
