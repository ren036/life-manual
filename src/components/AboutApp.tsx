import { Button, Group, Paper, Progress, Stack, Text } from '@mantine/core';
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
  const status = useSyncExternalStore(subscribeToUpdates, getUpdateStatus);
  const { phase, website, progress } = status;
  const preparing = phase === 'available' || phase === 'downloading';
  const [notice, setNotice] = useState<{ message: string; snapshot: typeof status }>();
  const message = (text: string) => setNotice({ message: text, snapshot: getUpdateStatus() });
  async function check() {
    if (import.meta.env.DEV) return message('开发模式会自动加载本地改动，发布版支持在线检查更新。');
    if (!navigator.onLine) return message('当前离线，请联网后再试。');
    if (!('serviceWorker' in navigator))
      return message('请在支持离线服务的浏览器中通过 HTTPS 打开。');
    setNotice(undefined);
    try {
      await checkForUpdate(true);
    } catch {
      if (getUpdateStatus().phase === 'ready') message('无法连接网站，已下载的更新仍可使用。');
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
              loading={phase === 'checking'}
              disabled={preparing || phase === 'applying'}
              onClick={check}
            >
              {phase === 'retrying' || phase === 'failed' ? '立即重试' : '检查更新'}
            </Button>
          </Group>
          <Stack gap={5} role="status" aria-live="polite">
            {website && (
              <Text size="sm" fw={600}>
                网站版本 {website.version ? 'v' + website.version : '未标注'}
                {website.commit && ' · ' + website.commit}
              </Text>
            )}
            {phase === 'checking' ? (
              <Text size="sm">正在检查网站版本…</Text>
            ) : notice?.snapshot === status ? (
              <Text size="sm">{notice.message}</Text>
            ) : phase === 'current' ? (
              <Text size="sm">已是最新版本。</Text>
            ) : phase === 'available' ? (
              <Text size="sm">发现新版，正在准备后台下载…</Text>
            ) : phase === 'retrying' ? (
              <Text size="sm">网络较慢或更新暂不可用，稍后会自动重试。</Text>
            ) : phase === 'failed' ? (
              <Text size="sm" c="red">
                {status.error}
              </Text>
            ) : phase === 'ready' ? (
              <Text size="sm">更新就绪，刷新前请保存正在填写的内容。</Text>
            ) : phase === 'applying' ? (
              <Text size="sm">正在切换到新版…</Text>
            ) : null}
            {progress && (
              <>
                <Group justify="space-between" wrap="nowrap">
                  <Text size="sm" fw={600}>
                    {phase === 'retrying'
                      ? '下载暂停'
                      : progress.percent === 100
                        ? '正在校验'
                        : '正在下载'}
                  </Text>
                  <Text size="sm" fw={700} style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {progress.percent}%
                  </Text>
                </Group>
                <Progress
                  value={progress.percent}
                  aria-label="更新下载进度"
                  radius="xl"
                  m={0}
                  h={6}
                />
                <Text size="xs" c="dimmed">
                  已准备 {progress.done} / {progress.total} 个文件
                  {progress.reused > 0 && `，其中 ${progress.reused} 个已复用`}
                </Text>
              </>
            )}
          </Stack>
          {(phase === 'ready' || phase === 'applying') && (
            <Button fullWidth onClick={applyWaitingUpdate} loading={phase === 'applying'}>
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
