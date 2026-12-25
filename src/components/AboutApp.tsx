import { Button, Group, Paper, Progress, Stack, Text } from '@mantine/core';
import { ChevronDown, History, RefreshCw } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  applyWaitingUpdate,
  checkForUpdate,
  getUpdateStatus,
  subscribeToUpdates,
} from '../serviceWorker';

const releases = __APP_CHANGELOG__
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

function bytes(value: number) {
  if (value < 1024) return value + ' B';
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + ' KB';
  return (value / 1024 / 1024).toFixed(2) + ' MB';
}

function UpdateDetails({ status }: { status: ReturnType<typeof getUpdateStatus> }) {
  const { phase, progress, fileRetries, round, retryFile, retryAt, website } = status;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (phase !== 'downloading' && phase !== 'retrying') return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [phase]);
  const downloading = phase === 'downloading';
  const waiting =
    progress && downloading && progress.percent < 100
      ? Math.floor((now - progress.updatedAt) / 1000)
      : 0;
  const active = downloading ? (progress?.active ?? []) : [];
  const [first, ...others] = active.map((name) => name.slice('/assets/'.length));
  const delay = retryAt && Math.max(0, Math.ceil((retryAt - now) / 1000));
  const details = [
    website?.requestMs != null && '版本请求 ' + website.requestMs + ' ms',
    !!fileRetries && '资源重试 ' + fileRetries + ' 次',
    !!round && (phase === 'retrying' ? '第 ' + round + ' 次自动重试' : '后台重试 ' + round + ' 次'),
  ].filter(Boolean);
  return (
    <Stack gap={6} style={{ fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>
      {phase === 'retrying' && (
        <Text size="sm">
          {navigator.onLine
            ? delay
              ? `将在 ${delay} 秒后自动重试。`
              : '正在等待重试。'
            : '当前离线，联网后自动重试。'}
        </Text>
      )}
      {progress && (
        <>
          {phase !== 'ready' && (
            <>
              <Group justify="space-between" gap={4}>
                <Text size="sm" fw={600}>
                  {!downloading ? '下载暂停' : progress.percent === 100 ? '正在校验' : '正在下载'}
                </Text>
                {downloading && progress.percent < 100 && progress.size > 0 && (
                  <Text size="sm">{bytes(waiting >= 3 ? 0 : progress.speed)}/s</Text>
                )}
                <Text size="sm" fw={700}>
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
            </>
          )}
          {progress.size > 0 && (
            <Text size="sm">
              已下载 {bytes(progress.bytes)}
              {progress.bytes < progress.size && `，剩余 ${bytes(progress.size - progress.bytes)}`}
            </Text>
          )}
          {first &&
            (others.length ? (
              <details>
                <summary style={{ cursor: 'pointer', fontSize: 14 }}>
                  {first} 等 {active.length} 个文件
                </summary>
                {others.map((name) => (
                  <Text size="xs" c="dimmed" key={name}>
                    {name}
                  </Text>
                ))}
              </details>
            ) : (
              <Text size="sm">{first}</Text>
            ))}
          {waiting >= 3 && (
            <Text size="xs" c="dimmed">
              已有 {waiting} 秒未收到新数据
            </Text>
          )}
          <Text size="xs" c="dimmed">
            已准备 {progress.done} / {progress.total} 个文件
            {progress.reused > 0 && `，其中 ${progress.reused} 个已复用`}
          </Text>
          {progress.size > 0 && (
            <Text size="xs" c="dimmed">
              大小和速度按解压后的资源计算
            </Text>
          )}
        </>
      )}
      {retryFile && !active.includes(retryFile) && !['ready', 'applying'].includes(phase) && (
        <Text size="xs" c="dimmed">
          最近重试 {retryFile.slice('/assets/'.length)}
        </Text>
      )}
      {!!details.length && (
        <Text size="xs" c="dimmed">
          {details.join(' · ')}
        </Text>
      )}
    </Stack>
  );
}

export function AboutApp() {
  const [open, setOpen] = useState(false);
  const status = useSyncExternalStore(subscribeToUpdates, getUpdateStatus);
  const { phase, website } = status;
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
              <Text size="sm">
                {status.shell ? '正在获取首页和资源清单…' : '发现新版，正在准备后台下载…'}
              </Text>
            ) : phase === 'retrying' ? (
              <Text size="sm">{status.error?.split('，')[0] || '更新暂不可用'}</Text>
            ) : phase === 'failed' ? (
              <Text size="sm" c="red">
                {status.error}
              </Text>
            ) : phase === 'ready' ? (
              <Text size="sm">更新就绪，刷新前请保存正在填写的内容。</Text>
            ) : phase === 'applying' ? (
              <Text size="sm">正在切换到新版…</Text>
            ) : null}
          </Stack>
          {phase !== 'checking' && (website || phase === 'retrying' || phase === 'failed') && (
            <UpdateDetails status={status} />
          )}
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
