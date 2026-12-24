import { Button, Checkbox, Group, PasswordInput, Stack, Text } from '@mantine/core';
import { Download, KeyRound, LockKeyhole, Settings, ShieldCheck, Upload } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useBackLayer } from '../hooks/useBackLayer';
import { advanceOnEnter, keepFormVisible } from '../hooks/useEditorKeyboard';
import { VaultEntries } from '../components/VaultEntries';
import { EditorFrame } from '../components/EditorSheet';
import { localDateKey } from '../dueDates';
import { readVault, watchVaultReset, writeVault } from '../storage/vault';
import { toast } from '../toast';
import {
  createVault,
  readVaultBackup,
  sealVault,
  unlockVault,
  VaultError,
  type Vault,
} from '../vault';

interface Props {
  settings: boolean;
}

const idleMs = 5 * 60 * 1000;

export function VaultPage(props: Props) {
  const [generation, setGeneration] = useState(0);
  const [file, setFile] = useState<File>();
  const picker = useRef<HTMLInputElement>(null);
  // Remount the entire session, including forms and pending unlocks, on every lock.
  function reset(backup?: File) {
    setFile(backup);
    setGeneration((n) => n + 1);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    let timer: number;
    let deadline = Date.now() + idleMs;
    const lock = () => {
      window.clearTimeout(timer);
      deadline = Date.now() + idleMs;
      flushSync(() => reset());
    };
    const activity = () => {
      if (Date.now() >= deadline) lock();
      deadline = Date.now() + idleMs;
      window.clearTimeout(timer);
      timer = window.setTimeout(lock, idleMs);
    };
    const visibility = () => {
      if (document.hidden) lock();
      else activity();
    };
    const events = ['pointerdown', 'keydown', 'input', 'wheel', 'touchmove'];
    activity();
    events.forEach((event) =>
      window.addEventListener(event, activity, { capture: true, passive: true }),
    );
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', lock);
    const stopWatching = watchVaultReset(lock);
    return () => {
      stopWatching();
      clearTimeout(timer);
      events.forEach((event) => window.removeEventListener(event, activity, true));
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', lock);
    };
  }, []);

  return (
    <section className="vault">
      {!window.isSecureContext || !window.crypto?.subtle ? (
        <p role="alert">密码本需要安全连接。请使用 HTTPS 或本机 localhost 打开。</p>
      ) : (
        <Session
          key={generation}
          {...props}
          file={file}
          lock={() => reset()}
          chooseFile={() => picker.current?.click()}
        />
      )}
      <input
        hidden
        ref={picker}
        type="file"
        accept=".json,application/json"
        aria-label="选择密码本加密备份"
        onChange={(event) => {
          const selected = event.target.files?.[0];
          event.target.value = '';
          if (selected) reset(selected);
        }}
      />
    </section>
  );
}

interface SessionProps extends Props {
  file?: File;
  lock: () => void;
  chooseFile: () => void;
}

function Session({ file, settings, lock, chooseFile }: SessionProps) {
  const [saved, setSaved] = useState<string | null>();
  const [backupFile, setBackupFile] = useState<string>();
  const [vault, setVault] = useState<Vault>();
  const [manage, setManage] = useState(settings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const alive = useRef(false);
  useBackLayer(!!vault && manage !== settings, () => {
    if (!busy) setManage(settings);
  });
  useBackLayer(!!file && !vault, () => {
    if (!busy) lock();
  });
  useLayoutEffect(() => {
    alive.current = true;
    let cancelled = false;
    Promise.all([readVault(), file ? readVaultBackup(file) : undefined])
      .then(([value, contents]) => {
        if (!cancelled) {
          setSaved(value);
          setBackupFile(contents);
        }
      })
      .catch((e) => {
        if (!cancelled)
          setError(e instanceof VaultError ? e.message : '无法读取密码本，请检查本机存储权限。');
      });
    return () => {
      cancelled = true;
      alive.current = false;
    };
  }, []);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    setError('');
  }, [!!vault, manage]);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (e) {
      setError(
        e instanceof VaultError ? e.message : '操作失败，请检查存储空间和浏览器权限后重试。',
      );
    } finally {
      setBusy(false);
    }
  }
  async function save(next: Vault, message: string) {
    const encrypted = await sealVault(next);
    if (!alive.current || saved === undefined) return;
    await writeVault(saved, encrypted, !vault || next.salt !== vault.salt);
    if (!alive.current) return;
    setSaved(encrypted);
    setVault(next);
    toast(message);
  }
  async function enter(form: FormData) {
    const master = value(form, 'master');
    if (file && backupFile) {
      const current = saved ? await unlockVault(saved, master) : null;
      const backup = await unlockVault(backupFile, value(form, 'backup'));
      if (current) {
        await save({ ...current, entries: backup.entries }, '已恢复，仍使用本机主密码');
      } else {
        await save(await createVault(value(form, 'backup'), backup.entries), '密码本已恢复');
      }
    } else if (saved) {
      const opened = await unlockVault(saved, master);
      if ((await readVault()) !== saved) {
        if (alive.current) {
          lock();
          toast('密码本已更新，请重新解锁');
        }
        return;
      }
      if (alive.current) setVault(opened);
    } else {
      await save(await createVault(newMaster(form)), '密码本已创建');
    }
  }

  if (saved === undefined)
    return error ? (
      <div className="vault-card vault-gate" role="alert">
        <Text mb="md">{error}</Text>
        <Group>
          {file && <Button onClick={chooseFile}>重新选择</Button>}
          <Button variant="default" onClick={lock}>
            {file ? '取消恢复' : '重试'}
          </Button>
        </Group>
      </div>
    ) : (
      <p role="status">正在读取密码本…</p>
    );
  return (
    <>
      {vault && (
        <div className="vault-heading">
          <h1>{manage ? '密码本设置' : '密码本'}</h1>
          <Button
            variant="subtle"
            disabled={busy}
            onClick={() => setManage(!manage)}
            leftSection={manage ? <KeyRound size={16} /> : <Settings size={16} />}
          >
            {manage ? '密码列表' : '安全设置'}
          </Button>
          <Button variant="light" leftSection={<LockKeyhole size={16} />} onClick={lock}>
            上锁
          </Button>
        </div>
      )}
      <fieldset disabled={busy}>
        {!vault ? (
          <form
            className="vault-card vault-gate"
            ref={keepFormVisible}
            autoComplete="off"
            onKeyDown={advanceOnEnter}
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              void run(() => enter(form));
            }}
          >
            <Stack gap="md">
              <div className="vault-emblem">
                <LockKeyhole size={26} />
              </div>
              <h1>{file ? '恢复密码本' : saved ? '解锁密码本' : '创建密码本'}</h1>
              {file ? (
                <>
                  <Text size="sm">{file.name}</Text>
                  <Secret name="backup" label="备份时的主密码" />
                  {saved ? (
                    <>
                      <Secret name="master" label="本机主密码" />
                      <Checkbox
                        required
                        label="确认用备份替换本机全部密码记录，保留本机主密码。此操作无法撤销。"
                      />
                    </>
                  ) : (
                    <Text size="sm">恢复后使用备份时的主密码。</Text>
                  )}
                </>
              ) : saved ? (
                <Secret name="master" label="主密码" />
              ) : (
                <>
                  <Text size="sm">
                    账号、密码和备注仅在本机加密保存。请记牢主密码，忘记后无法找回。清除站点数据或换机前，请导出全量备份或密码本加密备份。
                  </Text>
                  <NewMaster />
                </>
              )}
              {error && (
                <Text role="alert" c="red" size="sm">
                  {error}
                </Text>
              )}
              <Button type="submit" loading={busy}>
                {file ? '确认恢复' : saved ? '解锁' : '创建密码本'}
              </Button>
              {file ? (
                <Button variant="default" onClick={lock}>
                  取消恢复
                </Button>
              ) : (
                <Button variant="subtle" leftSection={<Upload size={16} />} onClick={chooseFile}>
                  从密码本备份恢复
                </Button>
              )}
            </Stack>
          </form>
        ) : manage ? (
          <VaultSettings
            saved={saved!}
            error={error}
            busy={busy}
            clearError={() => setError('')}
            run={run}
            chooseFile={chooseFile}
            change={async (master) => {
              await save(await createVault(master, vault.entries), '主密码已更新，请重新导出备份');
              setManage(false);
            }}
            remove={async () => {
              if (!alive.current) return;
              await writeVault(saved, null);
              if (alive.current) {
                lock();
                toast('本机密码本已删除');
              }
            }}
          />
        ) : (
          <VaultEntries
            entries={vault.entries}
            busy={busy}
            error={error}
            clearError={() => setError('')}
            save={(entries, done) => {
              void run(async () => {
                await save({ ...vault, entries }, '密码本已更新');
                done();
              });
            }}
          />
        )}
      </fieldset>
      <p className="vault-hint">
        <ShieldCheck size={16} />
        离开此页、切到后台或闲置 5 分钟后自动上锁。未保存的内容会丢失。
      </p>
    </>
  );
}

function value(form: FormData, key: string) {
  return String(form.get(key) ?? '');
}
function newMaster(form: FormData) {
  const master = value(form, 'next');
  if (master !== value(form, 'confirm')) throw new VaultError('两次输入的主密码不一致。');
  return master;
}
function Secret({ name, label }: { name: string; label: string }) {
  return (
    <PasswordInput
      required
      label={label}
      name={name}
      enterKeyHint={name === 'next' ? 'next' : undefined}
      size="md"
      autoComplete="off"
      visibilityToggleButtonProps={{ 'aria-label': '显示或隐藏' + label }}
    />
  );
}
function NewMaster() {
  return (
    <>
      <Secret name="next" label="新主密码（至少 4 位）" />
      <Secret name="confirm" label="确认主密码" />
      <Text size="xs" c="dimmed">
        可以只用数字。四位数字容易被猜到，保存重要账号时建议用更长的密码。
      </Text>
    </>
  );
}

function exportVault(saved: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([saved], { type: 'application/json' }));
  link.download = '密码本加密备份-' + localDateKey() + '.json';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

function VaultSettings({
  saved,
  busy,
  error,
  clearError,
  run,
  change,
  remove,
  chooseFile,
}: {
  saved: string;
  busy: boolean;
  error: string;
  clearError: () => void;
  run: (task: () => Promise<void>) => Promise<void>;
  change: (master: string) => Promise<void>;
  remove: () => Promise<void>;
  chooseFile: () => void;
}) {
  const [mode, setMode] = useState<'change' | 'delete'>();
  function cancel() {
    clearError();
    setMode(undefined);
  }
  return (
    <Stack>
      <Button
        variant="default"
        leftSection={<KeyRound size={16} />}
        onClick={() => setMode('change')}
      >
        修改主密码
      </Button>
      <div className="vault-card">
        <h2>单独备份密码本</h2>
        <Text size="sm" my="md">
          全量备份已包含加密密码本，也可以在这里单独导出。请保管好备份时的主密码，修改主密码不会更改旧备份。
        </Text>
        <Stack gap="sm">
          <Button leftSection={<Download size={16} />} onClick={() => exportVault(saved)}>
            导出密码本加密备份
          </Button>
          <Button variant="default" leftSection={<Upload size={16} />} onClick={chooseFile}>
            从密码本备份恢复
          </Button>
        </Stack>
      </div>
      <details className="danger-options">
        <summary>更多数据选项</summary>
        <Button variant="subtle" color="red" onClick={() => setMode('delete')}>
          删除本机密码本
        </Button>
      </details>
      {mode && (
        <EditorFrame
          title={mode === 'delete' ? '删除本机密码本' : '修改主密码'}
          height={mode === 'delete' ? 'min(78dvh,360px)' : 'min(88dvh,540px)'}
          locked={busy}
          onClose={cancel}
          closeLabel="取消操作"
        >
          <form
            className="editor-sheet__form"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              void run(async () => {
                await unlockVault(saved, value(form, 'master'));
                if (mode === 'change') await change(newMaster(form));
                else await remove();
              });
            }}
          >
            <Stack className="editor-sheet__scroll" inert={busy}>
              <Secret name="master" label="当前主密码" />
              {mode === 'change' ? (
                <NewMaster />
              ) : (
                <Checkbox required label="永久删除本机密码本和所有密码记录，不进入回收站。" />
              )}
            </Stack>
            <Stack className="editor-sheet__footer" gap="xs">
              {error && (
                <Text role="alert" c="red" size="sm">
                  {error}
                </Text>
              )}
              <Button type="submit" loading={busy} color={mode === 'delete' ? 'red' : undefined}>
                {mode === 'delete' ? '确认永久删除' : '保存新主密码'}
              </Button>
            </Stack>
          </form>
        </EditorFrame>
      )}
    </Stack>
  );
}
