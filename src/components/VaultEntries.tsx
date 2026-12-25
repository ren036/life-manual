import {
  ActionIcon,
  Button,
  Group,
  Input,
  NativeSelect,
  Stack,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { useTimeout } from '@mantine/hooks';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  Globe,
  CreditCard,
  KeyRound,
  Link2,
  LockKeyhole,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Wifi,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { EditorFrame } from './EditorSheet';
import { bookmarkMatch, setBookmarkMatch, type Bookmark } from '../bookmarks';
import { SecretInput, useSecretVisibility } from './SecretInput';
import { Modal } from './BackLayers';
import { useBackLayer } from '../hooks/useBackLayer';
import { categories, generatePassword, type Entry } from '../vault';
import { errorToast, toast } from '../toast';

const icons = [Globe, CreditCard, Wifi, LockKeyhole, Mail, KeyRound];

async function copy(text: string, onCopied: () => void) {
  try {
    await navigator.clipboard.writeText(text);
    onCopied();
  } catch {
    errorToast('无法使用剪贴板，请手动复制');
  }
}

interface Props {
  entries: Entry[];
  bookmark?: Bookmark;
  busy: boolean;
  error: string;
  clearError: () => void;
  save: (entries: Entry[], done: () => void) => void;
}

export function VaultEntries({ entries, bookmark, save, busy, error, clearError }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [expanded, setExpanded] = useState<string>();
  const [editing, setEditing] = useState<Entry>();
  const [linking, setLinking] = useState(false);
  const stale =
    !!editing?.id &&
    JSON.stringify(entries.find((e) => e.id === editing.id)) !== JSON.stringify(editing);
  const host = bookmark && new URL(bookmark.url).host;
  const matches = (e: Entry) => {
    if (bookmark) return !!bookmarkMatch(bookmark, e);
    return (
      (!category || e.category === category) &&
      [e.name, e.account, e.url].some((field) =>
        field.toLowerCase().includes(query.trim().toLowerCase()),
      )
    );
  };
  const shown = entries.filter(matches);
  const opened = expanded ?? (bookmark && shown.length === 1 ? shown[0].id : '');
  const collapse = () => setExpanded('');
  function resetFilters() {
    setQuery('');
    setCategory('');
    collapse();
  }
  function edit(entry: Entry) {
    clearError();
    collapse();
    setEditing(entry);
  }
  function associate(site: Bookmark, entry: Entry, linked: boolean) {
    const next = entries.map((item) =>
      item.id === entry.id ? setBookmarkMatch(site, item, linked) : item,
    );
    save(next, () => {
      setLinking(false);
      setExpanded(linked ? entry.id : '');
    });
  }
  return (
    <Stack gap="sm">
      {editing && (
        <EntryForm
          initial={editing}
          bookmark={bookmark}
          stale={stale}
          busy={busy}
          error={error}
          cancel={() => {
            clearError();
            setEditing(undefined);
          }}
          submit={(value) => {
            if (stale) return;
            const entry =
              bookmark && !value.id && !matches(value)
                ? setBookmarkMatch(bookmark, value, true)
                : value;
            const next = entries.filter((e) => e.id !== entry.id);
            const id = entry.id || crypto.randomUUID();
            save([{ ...entry, id }, ...next], () => {
              setEditing(undefined);
              if (!matches(entry)) resetFilters();
              else if (bookmark) setExpanded(id);
              window.scrollTo(0, 0);
            });
          }}
        />
      )}
      {bookmark && (
        <div className="vault-card vault-site">
          <div>
            <strong>{bookmark.title}</strong>
            <bdi>{host}</bdi>
          </div>
          <Button
            component="a"
            href={bookmark.url}
            target="_blank"
            rel="noopener noreferrer"
            variant="light"
            rightSection={<ExternalLink size={15} />}
          >
            打开网站
          </Button>
        </div>
      )}
      <div className="vault-tools">
        {bookmark ? (
          <Text component="div" fw={600} size="sm">
            共 {shown.length} 个账号
          </Text>
        ) : (
          <TextInput
            aria-label="搜索密码本"
            placeholder="名称/账号/网址"
            aria-description="可搜索名称、账号或网址"
            autoComplete="off"
            spellCheck={false}
            leftSection={<Search size={16} />}
            rightSection={
              query ? (
                <Input.ClearButton
                  aria-label="清除搜索"
                  onClick={() => {
                    setQuery('');
                    collapse();
                  }}
                />
              ) : null
            }
            value={query}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
              collapse();
            }}
          />
        )}
        <Button
          leftSection={<Plus size={17} />}
          onClick={() =>
            edit({
              id: '',
              name: bookmark?.title ?? '',
              category: category || categories[0],
              account: '',
              password: '',
              url: bookmark?.url ?? '',
              notes: '',
            })
          }
        >
          新增密码
        </Button>
      </div>
      {bookmark && (
        <Button
          variant="default"
          leftSection={<Link2 size={16} />}
          onClick={() => {
            clearError();
            setLinking(true);
          }}
        >
          关联已有账号
        </Button>
      )}
      {bookmark && linking && (
        <AccountPicker
          bookmark={bookmark}
          entries={entries.filter((e) => !matches(e))}
          busy={busy}
          error={error}
          close={() => {
            if (!busy) {
              setLinking(false);
              clearError();
            }
          }}
          choose={(entry) => associate(bookmark, entry, true)}
        />
      )}
      {!bookmark && (
        <Group gap={8} aria-label="密码分类">
          {['', ...categories].map((item) => (
            <button
              type="button"
              className="vault-filter"
              key={item}
              aria-pressed={category === item}
              onClick={() => {
                setCategory(item);
                collapse();
              }}
            >
              {item || '全部'}
            </button>
          ))}
        </Group>
      )}
      {!editing && !linking && error && (
        <p role="alert" className="vault-error">
          {error}
        </p>
      )}
      {!shown.length && (
        <div className="vault-card vault-empty">
          <KeyRound size={30} />
          <h2>
            {bookmark ? '还没有匹配的账号' : entries.length ? '没有匹配的记录' : '还没有保存密码'}
          </h2>
          <Text size="sm">
            {bookmark
              ? '可以关联密码本中的已有账号，也可以新增密码，自动带入网站名称和网址。'
              : entries.length
                ? '试试其他关键词或分类。'
                : '点击「新增密码」保存第一个账号，也可以为它生成随机密码。'}
          </Text>
          {(query || category) && (
            <Button mt="md" variant="light" onClick={resetFilters}>
              清除搜索与筛选
            </Button>
          )}
        </div>
      )}
      {shown.map((entry) => {
        const open = opened === entry.id;
        const Icon = icons[categories.indexOf(entry.category)];
        return (
          <article className="vault-card vault-item" key={entry.id}>
            <button
              type="button"
              className="vault-row"
              aria-expanded={open}
              onClick={() => setExpanded(open ? '' : entry.id)}
            >
              <Icon size={20} />
              <span>
                <strong>{entry.name}</strong>
                <small>{entry.account || entry.category}</small>
              </span>
              {open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
            </button>
            {open && (
              <EntryDetails
                entry={entry}
                association={bookmark ? bookmarkMatch(bookmark, entry) : null}
                edit={() => edit(entry)}
                remove={() =>
                  bookmark
                    ? associate(bookmark, entry, false)
                    : save(
                        entries.filter((e) => e.id !== entry.id),
                        collapse,
                      )
                }
              />
            )}
          </article>
        );
      })}
    </Stack>
  );
}

function AccountPicker({
  bookmark,
  entries,
  busy,
  error,
  close,
  choose,
}: {
  bookmark: Bookmark;
  entries: Entry[];
  busy: boolean;
  error: string;
  close: () => void;
  choose: (entry: Entry) => void;
}) {
  const [query, setQuery] = useState('');
  const filtered = entries.filter((entry) =>
    [entry.name, entry.account, entry.url].some((value) =>
      value.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  return (
    <Modal
      opened
      centered
      title="关联已有账号"
      onClose={close}
      closeButtonProps={{ 'aria-label': '关闭账号选择' }}
    >
      <Stack gap="sm">
        <Text size="sm">
          选择账号关联到 <bdi>{new URL(bookmark.url).host}</bdi>，保留原登录网址。
        </Text>
        <TextInput
          type="search"
          autoComplete="off"
          placeholder="搜索名称、账号或网址"
          aria-label="搜索已有账号"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          leftSection={<Search size={16} />}
        />
        {error && (
          <Text role="alert" c="red" size="sm">
            {error}
          </Text>
        )}
        {!filtered.length && (
          <Text size="sm" c="dimmed">
            {entries.length ? '没有符合条件的账号' : '没有其他可关联的账号，可返回新增密码。'}
          </Text>
        )}
        {filtered.map((entry) => (
          <button
            type="button"
            className="vault-card vault-row"
            key={entry.id}
            disabled={busy}
            onClick={() => choose(entry)}
          >
            <KeyRound size={17} />
            <span>
              <strong>{entry.name}</strong>
              <small>{entry.account || entry.category}</small>
              {entry.url && <small>{entry.url}</small>}
            </span>
            <Link2 size={17} />
          </button>
        ))}
      </Stack>
    </Modal>
  );
}

function EntryDetails({
  entry,
  association,
  edit,
  remove,
}: {
  entry: Entry;
  association: string | null;
  edit: () => void;
  remove: () => void;
}) {
  const [visible, setVisible] = useSecretVisibility();
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState('');
  useEffect(() => {
    setVisible(false);
    setDeleting(false);
    setCopied('');
  }, [entry]);
  const feedback = useTimeout(() => setCopied(''), 2000);
  function copyField(field: '账号' | '密码') {
    void copy(field === '账号' ? entry.account : entry.password, () => {
      feedback.clear();
      setCopied(field);
      feedback.start();
    });
  }
  return (
    <Stack className="vault-details" gap="xs">
      <Group justify="space-between" gap={4}>
        <Text size="sm" c="dimmed">
          {entry.category}
          {association && ' · ' + association}
        </Text>
        <Text size="sm" c="pine" role="status">
          {copied && copied + '已复制'}
        </Text>
      </Group>
      {entry.account && (
        <div className="vault-field">
          <span>账号</span>
          <bdi>{entry.account}</bdi>
          <ActionIcon
            variant="subtle"
            size={40}
            aria-label="复制账号"
            onClick={() => copyField('账号')}
          >
            {copied === '账号' ? <Check size={18} /> : <Copy size={17} />}
          </ActionIcon>
        </div>
      )}
      <div className="vault-field">
        <span>密码</span>
        <bdi>{visible ? entry.password : '••••••••'}</bdi>
        <ActionIcon
          variant="subtle"
          size={40}
          aria-label={visible ? '隐藏密码' : '显示密码'}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </ActionIcon>
        <ActionIcon
          variant="subtle"
          size={40}
          aria-label="复制密码"
          onClick={() => copyField('密码')}
        >
          {copied === '密码' ? <Check size={18} /> : <Copy size={17} />}
        </ActionIcon>
      </div>
      {entry.url && (
        <div className="vault-field">
          <span>网址</span>
          <bdi>{entry.url}</bdi>
        </div>
      )}
      {entry.notes && (
        <div className="vault-field">
          <span>备注</span>
          <bdi>{entry.notes}</bdi>
        </div>
      )}
      {deleting && (
        <Text c="red" size="sm">
          {association
            ? '仅解除与此网址的关联，密码本中的账号和密码会保留。'
            : '永久删除这条密码？删除后无法从回收站恢复。'}
        </Text>
      )}
      <Group justify="flex-end">
        {deleting ? (
          <>
            <Button variant="default" onClick={() => setDeleting(false)}>
              取消
            </Button>
            <Button color="red" onClick={remove}>
              {association ? '确认解除' : '确认删除'}
            </Button>
          </>
        ) : (
          <>
            <Button variant="subtle" color="red" onClick={() => setDeleting(true)}>
              {association ? '解除关联' : '删除'}
            </Button>
            <Button variant="light" onClick={edit}>
              编辑
            </Button>
          </>
        )}
      </Group>
    </Stack>
  );
}

function EntryForm({
  initial,
  bookmark,
  stale,
  busy,
  error,
  cancel,
  submit,
}: {
  initial: Entry;
  bookmark?: Bookmark;
  stale: boolean;
  busy: boolean;
  error: string;
  cancel: () => void;
  submit: (e: Entry) => void;
}) {
  const [entry, setEntry] = useState(initial);
  const [confirm, setConfirm] = useState(false);
  const dirty = JSON.stringify(initial) !== JSON.stringify(entry);
  useBackLayer(confirm, () => setConfirm(false));
  function close() {
    if (dirty) setConfirm(!confirm);
    else cancel();
  }
  return (
    <EditorFrame
      title={entry.id ? '编辑密码' : '新增密码'}
      locked={busy}
      closeLabel="关闭密码编辑"
      onClose={close}
    >
      <form
        className="editor-sheet__form"
        autoComplete="off"
        spellCheck={false}
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy && !stale && !confirm && entry.name.trim() && entry.password)
            submit({ ...entry, name: entry.name.trim() });
        }}
      >
        <Stack gap="sm" className="editor-sheet__scroll" inert={confirm || busy}>
          <TextInput
            required
            label="名称"
            placeholder="例如 家里的 Wi-Fi"
            value={entry.name}
            onChange={(e) => setEntry({ ...entry, name: e.currentTarget.value })}
          />
          <NativeSelect
            label="分类"
            size="md"
            data={categories}
            value={entry.category}
            onChange={(e) => setEntry({ ...entry, category: e.currentTarget.value })}
          />
          <TextInput
            label="账号"
            autoCapitalize="none"
            value={entry.account}
            onChange={(e) => setEntry({ ...entry, account: e.currentTarget.value })}
          />
          <SecretInput
            required
            label="密码"
            size="md"
            autoComplete="off"
            autoCapitalize="none"
            visibilityToggleButtonProps={{ 'aria-label': '显示或隐藏密码' }}
            value={entry.password}
            onChange={(e) => setEntry({ ...entry, password: e.currentTarget.value })}
          />
          <Group gap="xs">
            <Button
              variant="light"
              leftSection={<RefreshCw size={16} />}
              onClick={() => setEntry({ ...entry, password: generatePassword() })}
            >
              生成随机密码
            </Button>
            <Button
              variant="subtle"
              disabled={!entry.password || stale}
              onClick={() => void copy(entry.password, () => toast('密码已复制到系统剪贴板'))}
            >
              复制密码
            </Button>
          </Group>
          <TextInput
            label="网址"
            inputMode="url"
            autoCapitalize="none"
            value={entry.url}
            onChange={(e) => setEntry({ ...entry, url: e.currentTarget.value })}
          />
          {bookmark && !bookmarkMatch(bookmark, entry) && (
            <Text size="sm" c="dimmed" role="status">
              {entry.id
                ? '保存后，这条记录将不再自动匹配此网址，仍可手动关联。'
                : '登录网址不同，保存后会手动关联到当前收藏。'}
            </Text>
          )}
          <Textarea
            label="备注"
            size="md"
            autosize
            minRows={2}
            value={entry.notes}
            onChange={(e) => setEntry({ ...entry, notes: e.currentTarget.value })}
          />
        </Stack>
        <Stack className="editor-sheet__footer" gap="xs">
          {stale && (
            <Text role="alert" c="red" size="sm">
              这条记录已在其他窗口修改或删除。请保留需要的内容，再关闭并重新打开。
            </Text>
          )}
          {error && (
            <Text role="alert" c="red" size="sm">
              {error}
            </Text>
          )}
          {confirm ? (
            <>
              <Text role="alert" size="sm">
                放弃未保存的修改？密码本不会保留草稿。
              </Text>
              <Group grow>
                <Button type="button" color="red" variant="light" onClick={cancel}>
                  放弃修改
                </Button>
                <Button type="button" onClick={() => setConfirm(false)}>
                  继续编辑
                </Button>
              </Group>
            </>
          ) : (
            <>
              <Text size="xs" c="dimmed" className="editor-sheet__vault-hint">
                密码本不保存草稿，请在离开前保存修改。
              </Text>
              <Button
                type="submit"
                fullWidth
                size="md"
                loading={busy}
                disabled={!entry.name.trim() || !entry.password || stale}
              >
                {entry.id ? '保存修改' : '保存密码'}
              </Button>
            </>
          )}
        </Stack>
      </form>
    </EditorFrame>
  );
}
