import { requestPersistentStorage } from '../standalone';
import { OfflineResources } from './OfflineResources';
import { StorageReport } from './StorageReport';
import { formatBytes } from '../storage/usage';
import { Drawer } from './BackLayers';
import {
  Button,
  FileButton,
  Group,
  Paper,
  Progress,
  Stack,
  Text,
  ThemeIcon,
  UnstyledButton,
} from '@mantine/core';
import {
  ChevronRight,
  Archive,
  Download,
  HardDrive,
  MonitorDown,
  ShieldCheck,
  Tags,
  Trash2,
  Upload,
} from 'lucide-react';
import { daysFromDate, localDateKey } from '../dueDates';
import { ReactNode, useEffect, useRef, useState } from 'react';

interface Props {
  open: boolean;
  embedded?: boolean;
  taskCount: number;
  onClose: () => void;
  onOpenTaskHistory: () => void;
  onExport: () => void;
  onImport: (file: File) => void;
  installAvailable: boolean;
  onInstall: () => void;
  trashCount: number;
  onOpenTrash: () => void;
  lastBackupAt?: number;
  pendingBackup: number;
  resolveBackup: (confirmed: boolean) => void;
  backupOverdue: boolean;
  exporting: boolean;
  activity: string;
  onOpenOrganize: () => void;
  onClearData: () => void;
}
export function SettingsSheet({
  open,
  embedded = false,
  taskCount,
  onClose,
  onOpenTaskHistory,
  onExport,
  onImport,
  installAvailable,
  onInstall,
  trashCount,
  onOpenTrash,
  lastBackupAt,
  pendingBackup,
  resolveBackup,
  backupOverdue,
  exporting,
  activity,
  onOpenOrganize,
  onClearData,
}: Props) {
  const resetFile = useRef<() => void>(null);
  const [expanded, setExpanded] = useState(false);
  const [cleaned, setCleaned] = useState(0);
  const [usage, setUsage] = useState<number>();
  const [quota, setQuota] = useState(0);
  const [persistent, setPersistent] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!open) return;
    const update = (event: Event) => setPersistent((event as CustomEvent<boolean>).detail);
    window.addEventListener('life-manual:persistence', update);
    navigator.storage
      ?.estimate?.()
      .then((estimate) => {
        setUsage(estimate.usage || 0);
        setQuota(estimate.quota || 0);
      })
      .catch(() => setUsage(undefined));
    navigator.storage
      ?.persisted?.()
      .then(setPersistent)
      .catch(() => setPersistent(false));
    return () => window.removeEventListener('life-manual:persistence', update);
  }, [open, trashCount, expanded, cleaned]);
  async function requestPersistence() {
    if (!navigator.storage?.persist) {
      setMessage('当前浏览器不支持持久化存储申请');
      return;
    }
    const granted = await requestPersistentStorage().catch(() => false);
    setPersistent(granted);
    setMessage(granted ? '已启用持久化存储' : '浏览器暂未授予持久化存储');
  }
  const daysSinceExport = lastBackupAt
    ? daysFromDate(localDateKey(), localDateKey(new Date(lastBackupAt)))
    : undefined;
  const percent = quota ? Math.min(100, Math.round(((usage ?? 0) / quota) * 100)) : 0;
  const Action = ({
    icon,
    title,
    description,
    onClick,
    color = 'pine',
    disabled,
  }: {
    icon: ReactNode;
    title: string;
    description?: string;
    onClick: () => void;
    color?: string;
    disabled?: boolean;
  }) => (
    <UnstyledButton
      className="settings-action"
      data-tone={color}
      w="100%"
      onClick={onClick}
      disabled={disabled}
    >
      <Paper withBorder radius="md">
        <Group wrap="nowrap">
          <ThemeIcon color={color} variant="light" radius="xl">
            {icon}
          </ThemeIcon>
          <Stack gap={0}>
            <Text c={color === 'red' ? 'red' : undefined} fw={650} size="sm">
              {title}
            </Text>
            {description && (
              <Text c="dimmed" size="xs">
                {description}
              </Text>
            )}
          </Stack>
          <ChevronRight className="settings-arrow" aria-hidden="true" size={17} />
        </Group>
      </Paper>
    </UnstyledButton>
  );
  const content = (
    <Stack className="settings-content" gap="sm">
      <h2 className="profile-section-title">备份与恢复</h2>
      {backupOverdue && !pendingBackup && (
        <Text size="sm" fw={600} mt="md" role="status">
          {lastBackupAt
            ? '最近 30 天未确认备份，建议现在备份。'
            : '尚未确认过全量备份，建议将备份文件存到设备之外。'}
        </Text>
      )}
      <Action
        icon={<Download size={18} />}
        title={exporting ? '正在生成备份…' : '一键全量备份'}
        disabled={!!activity}
        color={backupOverdue ? 'orange' : 'pine'}
        description={
          lastBackupAt
            ? `上次确认备份：${new Date(lastBackupAt).toLocaleDateString('zh-CN')}${daysSinceExport && daysSinceExport > 0 ? `（${daysSinceExport} 天前）` : ''}`
            : '尚未确认备份'
        }
        onClick={onExport}
      />
      {!!pendingBackup && (
        <Paper withBorder radius="lg">
          <Stack gap="xs">
            <Text size="sm" fw={600}>
              已发起下载，文件保存好了吗？
            </Text>
            <Text size="xs" c="dimmed">
              {new Date(pendingBackup).toLocaleString('zh-CN')} · 确认后才会更新备份提醒。
            </Text>
            <Group grow>
              <Button variant="default" onClick={() => resolveBackup(false)}>
                未保存
              </Button>
              <Button onClick={() => resolveBackup(true)}>确认已保存</Button>
            </Group>
          </Stack>
        </Paper>
      )}
      <FileButton
        accept="application/json,.json"
        resetRef={resetFile}
        onChange={(file) => {
          resetFile.current?.();
          if (file) onImport(file);
        }}
      >
        {({ onClick }) => (
          <Action
            icon={<Upload size={18} />}
            title="从备份恢复"
            description="选择手册备份，预览后合并或覆盖"
            disabled={!!activity}
            onClick={onClick}
          />
        )}
      </FileButton>
      {activity && (
        <Text size="sm" c="pine" role="status">
          {activity}
        </Text>
      )}
      <Text className="settings-hint" c="dimmed" size="xs" mt="xs" mb="sm">
        全量备份包含加密的密码本，以及记录、附件、草稿、清单、收藏、历史和偏好设置。内置图库和缓存不导出。密码本以外的数据未加密，请妥善保管文件。
      </Text>
      <h2 className="profile-section-title">设备与存储</h2>
      <Paper withBorder radius="lg">
        <Group gap="sm" mb="sm">
          <ThemeIcon variant="light" radius="xl">
            <HardDrive size={18} />
          </ThemeIcon>
          <Stack gap={0}>
            <Text fw={650} size="sm">
              本机存储
            </Text>
            <Text c="dimmed" size="xs">
              {usage === undefined ? '浏览器未提供用量' : '已用 ' + formatBytes(usage)}
              {quota ? ' / 总额度 ' + formatBytes(quota) : ''}
            </Text>
          </Stack>
        </Group>
        {!!quota && <Progress value={percent} radius="xl" aria-label={`已使用 ${percent}%`} />}
        <UnstyledButton
          className="storage-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          附件占用分析
          <ChevronRight size={16} />
        </UnstyledButton>
        {expanded && <StorageReport onClean={() => setCleaned((n) => n + 1)} key={trashCount} />}
      </Paper>
      <OfflineResources />
      {installAvailable && (
        <Action icon={<MonitorDown size={18} />} title="安装到主屏幕" onClick={onInstall} />
      )}
      <Action
        icon={<ShieldCheck size={18} />}
        title="持久化存储"
        description={persistent ? '已启用' : '未启用'}
        onClick={requestPersistence}
      />
      {message && (
        <Text c="pine" size="sm" role="status">
          {message}
        </Text>
      )}
      <h2 className="profile-section-title">整理与管理</h2>
      <Action icon={<Tags size={18} />} title="批量整理" onClick={onOpenOrganize} />
      <Action
        icon={<Trash2 size={18} />}
        title="回收站"
        description={trashCount ? `${trashCount} 项内容，删除后保留 30 天` : '回收站是空的'}
        onClick={onOpenTrash}
      />
      {taskCount > 0 && (
        <Action
          icon={<Archive size={18} />}
          title="历史待办"
          description={`${taskCount} 项旧待办`}
          onClick={onOpenTaskHistory}
        />
      )}
      <details className="danger-options">
        <summary>更多数据选项</summary>{' '}
        <Text c="red" size="xs" fw={700} mt="md">
          危险操作
        </Text>
        <Action
          icon={<Trash2 size={18} />}
          title="清空手册数据"
          description="删除记录、附件和回收站内容，保留独立密码本"
          color="red"
          disabled={!!activity}
          onClick={onClearData}
        />
      </details>
      <Text c="dimmed" size="xs" ta="center" pt="xs">
        生活手册 · v{__APP_VERSION__}
      </Text>
    </Stack>
  );
  return embedded ? (
    content
  ) : (
    <Drawer
      opened={open}
      onClose={onClose}
      title="设置与数据"
      position="bottom"
      size="min(88dvh, 680px)"
      radius="lg"
      overlayProps={{ backgroundOpacity: 0.3, blur: 2 }}
    >
      {content}
    </Drawer>
  );
}
