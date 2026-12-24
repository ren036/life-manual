import {
  ActionIcon,
  Button,
  Group,
  Input,
  NativeSelect,
  PasswordInput,
  Stack,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Globe,
  CreditCard,
  KeyRound,
  LockKeyhole,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Wifi,
} from 'lucide-react';
import { useState } from 'react';
import { EditorFrame } from './EditorSheet';
import { useBackLayer } from '../hooks/useBackLayer';
import { categories, generatePassword, type Entry } from '../vault';
import { errorToast, toast } from '../toast';

const icons = [Globe, CreditCard, Wifi, LockKeyhole, Mail, KeyRound];

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast('已复制到系统剪贴板');
  } catch {
    errorToast('无法使用剪贴板，请手动复制');
  }
}

interface Props {
  entries: Entry[];
  busy: boolean;
  error: string;
  clearError: () => void;
  save: (entries: Entry[], done: () => void) => void;
}

export function VaultEntries({ entries, save, busy, error, clearError }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [expanded, setExpanded] = useState('');
  const [editing, setEditing] = useState<Entry>();
  const matches = (e: Entry) =>
    (!category || e.category === category) &&
    [e.name, e.account, e.url].some((field) =>
      field.toLowerCase().includes(query.trim().toLowerCase()),
    );
  const shown = entries.filter(matches);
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
  return (
    <Stack gap="sm">
      {editing && (
        <EntryForm
          initial={editing}
          busy={busy}
          error={error}
          cancel={() => {
            clearError();
            setEditing(undefined);
          }}
          submit={(entry) => {
            const next = entries.filter((e) => e.id !== entry.id);
            save([{ ...entry, id: entry.id || crypto.randomUUID() }, ...next], () => {
              setEditing(undefined);
              if (!matches(entry)) resetFilters();
              window.scrollTo(0, 0);
            });
          }}
        />
      )}
      <div className="vault-tools">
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
        <Button
          leftSection={<Plus size={17} />}
          onClick={() =>
            edit({
              id: '',
              name: '',
              category: category || categories[0],
              account: '',
              password: '',
              url: '',
              notes: '',
            })
          }
        >
          新增密码
        </Button>
      </div>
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
      {!editing && error && (
        <p role="alert" className="vault-error">
          {error}
        </p>
      )}
      {!shown.length && (
        <div className="vault-card vault-empty">
          <KeyRound size={30} />
          <h2>{entries.length ? '没有匹配的记录' : '还没有保存密码'}</h2>
          <Text size="sm">
            {entries.length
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
        const open = expanded === entry.id;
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
                edit={() => edit(entry)}
                remove={() =>
                  save(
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

function EntryDetails({
  entry,
  edit,
  remove,
}: {
  entry: Entry;
  edit: () => void;
  remove: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  return (
    <Stack className="vault-details" gap="xs">
      <Text size="sm" c="dimmed">
        {entry.category}
      </Text>
      {entry.account && (
        <div className="vault-field">
          <span>账号</span>
          <bdi>{entry.account}</bdi>
          <ActionIcon
            variant="subtle"
            size={40}
            aria-label="复制账号"
            onClick={() => void copy(entry.account)}
          >
            <Copy size={17} />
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
          onClick={() => void copy(entry.password)}
        >
          <Copy size={17} />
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
          永久删除这条密码？删除后无法从回收站恢复。
        </Text>
      )}
      <Group justify="flex-end">
        {deleting ? (
          <>
            <Button variant="default" onClick={() => setDeleting(false)}>
              取消
            </Button>
            <Button color="red" onClick={remove}>
              确认删除
            </Button>
          </>
        ) : (
          <>
            <Button variant="subtle" color="red" onClick={() => setDeleting(true)}>
              删除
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
  busy,
  error,
  cancel,
  submit,
}: {
  initial: Entry;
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
          if (!busy && !confirm && entry.name.trim() && entry.password)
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
          <PasswordInput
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
              disabled={!entry.password}
              onClick={() => void copy(entry.password)}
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
                切到后台或闲置 5 分钟会自动上锁，未保存的内容会丢失。
              </Text>
              <Button
                type="submit"
                fullWidth
                size="md"
                loading={busy}
                disabled={!entry.name.trim() || !entry.password}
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
