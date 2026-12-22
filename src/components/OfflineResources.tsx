import { lazy, Suspense } from 'react';
import { Button, Group, Stack, Text, Paper } from '@mantine/core';
import { CloudDownload, ChevronDown } from 'lucide-react';
import { useState, useEffect } from 'react';
import {
  readOfflineStatus,
  cacheResources,
  offlineGroups,
  supportsOffline,
  type OfflineGroup,
} from '../offline';
import { checkForUpdate } from '../serviceWorker';

const PhotoCache = lazy(async () => ({ default: (await import('./PhotoCache')).PhotoCache }));
export function OfflineResources() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Awaited<ReturnType<typeof readOfflineStatus>>>();
  const [saving, setSaving] = useState<OfflineGroup>();
  const [message, setMessage] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const [tick, refresh] = useState(0);
  useEffect(() => {
    if (!open || !supportsOffline) return;
    let active = true;
    let timer: number | undefined;
    setOnline(navigator.onLine);
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    async function check() {
      try {
        const next = await readOfflineStatus();
        if (!active) return;
        setStatus(next);
        if (saving || !next || next.some((item) => !item.ready))
          timer = window.setTimeout(check, saving || !next ? 1200 : 8000);
      } catch {
        if (active) setMessage('无法读取离线缓存，请检查存储权限。');
      }
    }
    void check();
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, [open, saving, tick]);
  async function download(group: OfflineGroup) {
    setSaving(group);
    setMessage('');
    try {
      if (!status) {
        const active = (await navigator.serviceWorker.getRegistration())?.active;
        if (active && new URL(active.scriptURL).searchParams.get('v') === __DEPLOYED_AT__)
          await cacheResources('core');
        await checkForUpdate();
        setMessage('正在重新检查离线服务，如有新版本请按提示刷新。');
      } else {
        await cacheResources(group);
        const next = await readOfflineStatus();
        setStatus(next);
        if (!next?.find((entry) => entry.group === group)?.ready) throw Error();
        setMessage(offlineGroups[group] + '已备好');
      }
    } catch {
      setMessage('未能保存全部资源。请检查连接和剩余空间后重试。');
    } finally {
      setSaving(undefined);
      refresh((n) => n + 1);
    }
  }
  return (
    <Paper withBorder radius="lg">
      <button
        className="offline-toggle"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <CloudDownload size={19} />
        离线资源
        <ChevronDown size={17} />
      </button>
      {open && (
        <Stack gap="xs" mt="xs">
          {!supportsOffline ? (
            <Text size="sm" c="dimmed">
              请在支持离线缓存的浏览器上，通过 HTTPS 或本机 localhost 打开生产版。
            </Text>
          ) : (
            <>
              <Text size="xs" c="dimmed">
                {online
                  ? '只下载缺少的文件。文字识别和 PDF 字体可按需保存。'
                  : '当前离线，恢复连接后可补全资源。'}
              </Text>
              <Group justify="space-between">
                <Text size="sm">摄影灵感库</Text>
                <Suspense fallback={null}>
                  <PhotoCache />
                </Suspense>
              </Group>
              {status ? (
                status.map(({ group, count, total, ready }) => (
                  <Group key={group} justify="space-between" wrap="nowrap">
                    <Text size="sm">{offlineGroups[group]}</Text>
                    {ready ? (
                      <Text size="xs" c="dimmed">
                        已就绪 · {count}/{total}
                      </Text>
                    ) : (
                      <Button
                        size="compact-sm"
                        mih={38}
                        variant="light"
                        aria-label={'补全' + offlineGroups[group]}
                        disabled={!!saving || !online}
                        onClick={() => void download(group)}
                      >
                        {saving === group ? '下载中' : count ? '补全' : '下载'} {count}/{total}
                      </Button>
                    )}
                  </Group>
                ))
              ) : (
                <Group>
                  <Text size="sm">尚未完成离线准备</Text>
                  <Button
                    variant="light"
                    size="xs"
                    disabled={!!saving || !online}
                    onClick={() => void download('core')}
                  >
                    重新检查
                  </Button>
                </Group>
              )}
            </>
          )}
          {message && (
            <Text size="xs" role="status">
              {message}
            </Text>
          )}
        </Stack>
      )}
    </Paper>
  );
}
