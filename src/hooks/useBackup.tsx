import { isStandalone, protectStandaloneData } from '../standalone';
import {
  clearPersonalPreferences,
  recentDocumentKey,
  recentPhotoKey,
  themeKey,
} from '../preferences';
import { resetPageState } from './usePageState';
import { clearThumbnails } from '../thumbnails';
import { Stack, Text, useMantineColorScheme } from '@mantine/core';
import { modals } from '@mantine/modals';
import { useEffect, useState } from 'react';
import { isBackupOverdue } from '../dataSafety';
import { localDateKey } from '../dueDates';
import { newBookmarks } from '../bookmarks';
import { clearAllData, exportBackup, importBackup, parseBackup } from '../storage/database';
import { readSnapshot } from '../storage/database';
import { watchVaultPresence } from '../storage/vault';
import { prepareTrash, groups, previewMerge, type ImportOptions } from '../storage/backupPlan';
import { ImportPreview } from '../components/ImportPreview';
import { errorToast, toast } from '../toast';
import type { AppTab } from '../types';
import type { AppStore } from './useAppData';

const LAST_BACKUP_KEY = 'life-manual-last-backup-at';
const PENDING_KEY = 'life-manual:pending-backup';
const BACKUP_BASELINE_KEY = 'life-manual-backup-baseline';
function backupBaseline() {
  const saved = Number(localStorage.getItem(BACKUP_BASELINE_KEY));
  if (Number.isFinite(saved) && saved > 0) return saved;
  const now = Date.now();
  localStorage.setItem(BACKUP_BASELINE_KEY, String(now));
  return now;
}

export function useBackup(
  { recipes, documents, tasks, notes, bookmarks, refresh }: AppStore,
  setTab: (tab: AppTab) => void,
  closePanel: () => void,
) {
  const { setColorScheme, clearColorScheme } = useMantineColorScheme();
  const [lastBackupAt, setLastBackupAt] = useState<number | undefined>(() => {
    const value = Number(localStorage.getItem(LAST_BACKUP_KEY));
    return Number.isFinite(value) && value > 0 ? value : undefined;
  });
  const [pendingBackup, setPendingBackup] = useState(
    () => Number(localStorage.getItem(PENDING_KEY)) || 0,
  );
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === PENDING_KEY) setPendingBackup(Number(event.newValue) || 0);
      if (event.key === LAST_BACKUP_KEY) setLastBackupAt(Number(event.newValue) || undefined);
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  function resolveBackup(confirmed: boolean) {
    if (!pendingBackup || Number(localStorage.getItem(PENDING_KEY)) !== pendingBackup) return;
    if (confirmed) {
      localStorage.setItem(LAST_BACKUP_KEY, String(pendingBackup));
      setLastBackupAt(pendingBackup);
      toast('已确认备份文件保存成功');
    }
    localStorage.removeItem(PENDING_KEY);
    setPendingBackup(0);
  }
  const [exporting, setExporting] = useState(false);
  const [activity, setActivity] = useState('');
  const progress = (verb: string) => (done: number, total: number) => {
    if (done === total || done % Math.max(1, Math.ceil(total / 100)) === 0)
      setActivity(verb + ' · ' + done + ' / ' + total);
  };
  const [hasVault, setHasVault] = useState(false);
  useEffect(() => watchVaultPresence(setHasVault), []);
  const hasData =
    hasVault ||
    recipes.length + documents.length + tasks.length + notes.length + bookmarks.length > 0;
  const [backupOverdue, setBackupOverdue] = useState(false);
  useEffect(() => {
    if (!hasData) {
      setBackupOverdue(false);
      return;
    }
    protectStandaloneData();
    const reference = lastBackupAt ?? backupBaseline();
    const update = () =>
      setBackupOverdue(
        !!pendingBackup || isBackupOverdue(reference, Date.now(), !lastBackupAt && isStandalone()),
      );
    update();
    const timer = window.setInterval(update, 60 * 60 * 1000);
    window.addEventListener('focus', update);
    window.addEventListener('pageshow', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
      window.removeEventListener('pageshow', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [hasData, lastBackupAt, pendingBackup]);

  async function downloadBackup() {
    if (exporting || activity) return;
    setActivity('正在读取记录…');
    setExporting(true);
    try {
      const backup = await exportBackup(progress('正在导出附件'));
      const url = URL.createObjectURL(backup);
      try {
        const link = document.createElement('a');
        link.href = url;
        link.download = `生活手册全量备份-${localDateKey()}.json`;
        link.click();
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
      const exportedAt = Date.now();
      localStorage.setItem(PENDING_KEY, String(exportedAt));
      setPendingBackup(exportedAt);
    } catch (error) {
      errorToast(error instanceof Error ? '导出失败：' + error.message : '备份导出失败，请重试');
    } finally {
      setExporting(false);
      setActivity('');
    }
  }

  function confirmClearAllData() {
    modals.openConfirmModal({
      centered: true,
      title: '清空手册数据？',
      children: (
        <Stack gap="xs">
          <Text size="sm">
            手册记录、网址收藏、附件、草稿、采购清单、回收站内容、拍照收藏和搜索历史都会被永久删除。独立密码本和内置图库会保留。
          </Text>
          <Text size="sm" c="red" fw={700}>
            此操作无法撤销，建议先做一次全量备份。
          </Text>
        </Stack>
      ),
      labels: { confirm: '确认清空', cancel: '取消' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        try {
          await clearAllData();
          resetPageState();
          clearThumbnails();
          clearPersonalPreferences();
          localStorage.removeItem(PENDING_KEY);
          setPendingBackup(0);
          localStorage.removeItem(LAST_BACKUP_KEY);
          const nextBaseline = Date.now();
          localStorage.setItem(BACKUP_BASELINE_KEY, String(nextBaseline));
          setLastBackupAt(undefined);
          await refresh();
          closePanel();
          setTab('home');
          toast('手册数据已清空，密码本未受影响');
        } catch {
          errorToast('清空失败，请重试');
        }
      },
    });
  }

  async function restoreBackup(file: File) {
    if (activity) return;
    setActivity('正在验证备份…');
    try {
      const backup = parseBackup(JSON.parse(await file.text()) as unknown);
      const snapshot = await readSnapshot(backup, progress('正在比对附件'));
      const now = Date.now();
      const options: ImportOptions = {
        mode: 'merge',
        choices: new Map(),
        keepDrafts: !backup.personal,
        keepShopping: !backup.personal,
        restoreVault: !!backup.personal?.vault && !snapshot.vault,
      };
      modals.openConfirmModal({
        centered: true,
        title: '选择导入方式',
        children: (
          <ImportPreview
            backup={backup}
            now={now}
            localBackup={snapshot.backup}
            localVault={snapshot.vault}
            editors={snapshot.editors}
            options={options}
          />
        ),
        labels: { confirm: '开始导入', cancel: '取消' },
        confirmProps: { color: 'pine' },
        onConfirm: async () => {
          try {
            setActivity('正在准备导入…');
            const { backup: incoming, count } = prepareTrash(backup, now, !!options.renewExpired);
            const preview = previewMerge(snapshot.backup, incoming);
            const replace = options.mode === 'replace';
            const links = incoming.personal?.bookmarks ?? [];
            const addedLinks = newBookmarks(snapshot.editors.bookmarks ?? [], links).length;
            const total = groups.reduce((n, g) => n + incoming[g].length, links.length);
            if (replace && !total && count)
              throw new Error('备份中仅有过期记录，请先勾选保留过期记录');
            const warning = await importBackup(
              incoming,
              snapshot,
              options,
              progress('正在恢复附件'),
            );
            if (replace) {
              resetPageState();
              if (!incoming.personal) {
                localStorage.removeItem(recentDocumentKey);
                localStorage.removeItem(recentPhotoKey);
              }
            }
            if (incoming.personal) {
              const theme = localStorage.getItem(themeKey);
              if (theme === 'light' || theme === 'dark' || theme === 'auto') setColorScheme(theme);
              else clearColorScheme();
            }
            clearThumbnails();
            await refresh();
            setTab('home');
            closePanel();
            if (warning) {
              errorToast(warning);
              return;
            }
            const choices = [...preview.conflicts.keys()].map(
              (key) => options.choices.get(key) ?? 'local',
            );
            const added =
              preview.added +
              addedLinks +
              (replace ? 0 : choices.filter((v) => v === 'both').length);
            const changed = replace ? total - added : choices.filter((v) => v === 'backup').length;
            const skipped = total - added - changed + (options.renewExpired ? 0 : count);
            toast(
              (replace ? '备份已覆盖恢复' : '备份已合并导入') +
                ' · 新增 ' +
                added +
                ' 条，替换 ' +
                changed +
                ' 条，跳过 ' +
                skipped +
                ' 条' +
                (options.restoreVault ? ' · 密码本已恢复' : ''),
            );
          } catch (error) {
            errorToast(
              error instanceof Error ? `导入失败：${error.message}` : '导入失败，原数据已保留',
            );
          } finally {
            setActivity('');
          }
        },
      });
    } catch (error) {
      errorToast(
        error instanceof Error ? `无法预览备份：${error.message}` : '备份文件无效，未做任何修改',
      );
    } finally {
      setActivity('');
    }
  }

  return {
    activity,
    lastBackupAt,
    backupOverdue,
    exporting,
    downloadBackup,
    pendingBackup,
    resolveBackup,
    restoreBackup,
    confirmClearAllData,
  };
}
