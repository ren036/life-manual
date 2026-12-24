import { Button, Group, Paper, Stack, Text } from '@mantine/core';
import { ChevronDown, History, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import changelog from '../../CHANGELOG.md?raw';
import { checkForUpdate } from '../serviceWorker';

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
  const [message, setMessage] = useState('');
  async function check() {
    if (import.meta.env.DEV)
      return setMessage('开发模式会自动加载本地改动，发布版支持在线检查更新。');
    if (!navigator.onLine) return setMessage('当前离线，请联网后再试。');
    if (!('serviceWorker' in navigator))
      return setMessage('请在支持离线服务的浏览器中通过 HTTPS 打开。');
    setBusy(true);
    setMessage('');
    try {
      const changed = await checkForUpdate(true);
      setMessage(changed ? '发现更新，资源就绪后请按提示刷新。' : '已是最新版本。');
    } catch {
      setMessage('暂时无法检查更新，请稍后重试。');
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
              <Text fw={700}>v{__APP_VERSION__}</Text>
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
              onClick={check}
            >
              检查更新
            </Button>
          </Group>
          {message && (
            <Text role="status" size="sm">
              {message}
            </Text>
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
