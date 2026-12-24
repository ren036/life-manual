import { Button, Group, Paper, Stack, Text } from '@mantine/core';
import { ChevronDown, History, RefreshCw } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import changelog from '../../CHANGELOG.md?raw';
import {
  applyWaitingUpdate,
  checkForUpdate,
  getUpdateStatus,
  subscribeToUpdates,
} from '../serviceWorker';

const releases = changelog
  .split(/^## /m)
  .slice(1)
  .map((section) => {
    const [title, ...lines] = section.trim().split(/\r?\n/);
    return {
      title,
      items: lines.filter((line) => line.startsWith('- ')).map((line) => line.slice(2)),
    };
  });
const built = new Date(__DEPLOYED_AT__).toLocaleString('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function AboutApp() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const status = useSyncExternalStore(subscribeToUpdates, getUpdateStatus);
  const { phase, website } = status;
  const [notice, setNotice] = useState<{ message: string; snapshot: typeof status }>();
  const message = (text: string) => setNotice({ message: text, snapshot: getUpdateStatus() });
  async function check() {
    if (import.meta.env.DEV) return message('开发模式会自动加载本地改动，发布版支持在线检查更新。');
    if (!navigator.onLine) return message('当前离线，请联网后再试。');
    if (!('serviceWorker' in navigator))
      return message('请在支持离线服务的浏览器中通过 HTTPS 打开。');
    setBusy(true);
    setNotice(undefined);
    try {
      await checkForUpdate(true);
      if (getUpdateStatus().phase === 'current') message('已是最新版本。');
    } catch {
      if (getUpdateStatus().phase === 'ready') message('无法连接网站，已下载的更新仍可使用。');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h2 className="profile-section-title">关于生活手册</h2>
      <Paper withBorder radius="lg">
        <Stack gap="sm">
          <Group justify="space-between" wrap="nowrap">
            <div>
              <Text fw={700}>本机 v{__APP_VERSION__}</Text>
              <Text c="dimmed" size="xs">
                {import.meta.env.DEV ? '开发版' : '构建'}
                {__BUILD_COMMIT__ && ' · ' + __BUILD_COMMIT__}
              </Text>
              <Text c="dimmed" size="xs">
                {built}
              </Text>
            </div>
            <Button
              variant="light"
              size="sm"
              leftSection={<RefreshCw size={15} />}
              loading={busy}
              disabled={phase === 'applying'}
              onClick={check}
            >
              检查更新
            </Button>
          </Group>
          <Stack gap={5} role="status" aria-live="polite">
            {website && (
              <Text size="sm" fw={600}>
                网站版本 {website.version ? 'v' + website.version : '未标注'}
                {website.commit && ' · ' + website.commit}
              </Text>
            )}
            {busy ? (
              <Text size="sm">正在检查网站版本…</Text>
            ) : notice?.snapshot === status ? (
              <Text size="sm">{notice.message}</Text>
            ) : phase === 'failed' ? (
              <Text size="sm" c="red">
                {status.error}
              </Text>
            ) : phase === 'downloading' ? (
              <Text size="sm">
                {status.progress
                  ? `已准备 ${status.progress.done} / ${status.progress.total} 个核心资源`
                  : '发现更新，正在获取资源清单…'}
              </Text>
            ) : phase === 'ready' ? (
              <Text size="sm">新版已就绪，刷新前请保存正在填写的内容。</Text>
            ) : null}
          </Stack>
          {(phase === 'ready' || phase === 'applying') && (
            <Button
              fullWidth
              onClick={applyWaitingUpdate}
              loading={phase === 'applying'}
              disabled={busy}
            >
              刷新更新
            </Button>
          )}
          <button
            className="offline-toggle"
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
          >
            <History size={19} />
            更新日志
            <ChevronDown size={17} />
          </button>
          {open &&
            releases.map(({ title, items }) => (
              <Stack gap={5} key={title}>
                <Text fw={650} size="sm">
                  {title}
                </Text>
                {items.map((item, i) => (
                  <Text key={i} size="sm" style={{ overflowWrap: 'anywhere' }}>
                    · {item}
                  </Text>
                ))}
              </Stack>
            ))}
        </Stack>
      </Paper>
    </>
  );
}
