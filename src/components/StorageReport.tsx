import { modals } from '@mantine/modals';
import { errorToast, toast } from '../toast';
import { AttachmentGallery, useOpenAttachment } from './AttachmentViewer';
import { cleanupFiles, type UnusedFile } from '../storage/database';
import { Checkbox } from '@mantine/core';
import { clearThumbnails } from '../thumbnails';
import { Button, Group, Stack, Text, Loader } from '@mantine/core';
import { useEffect, useState } from 'react';
import { storageUsage } from '../storage/database';
import { formatBytes, storageCategories } from '../storage/usage';

export function StorageReport({ onClean }: { onClean: () => void }) {
  const [report, setReport] = useState<Awaited<ReturnType<typeof storageUsage>>>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setFailed(false);
    void storageUsage()
      .then((result) => {
        if (active) setReport(result);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  if (failed)
    return (
      <Button variant="subtle" onClick={() => retry(attempt + 1)}>
        统计失败，重新读取
      </Button>
    );
  if (!report)
    return (
      <Group role="status">
        <Loader size="sm" />
        正在统计附件…
      </Group>
    );
  return (
    <Stack gap="sm" mt="md" className="storage-report">
      <Group justify="space-between">
        <Text size="sm" fw={600}>
          {report.count} 个附件
        </Text>
        <Text fw={650}>{formatBytes(report.bytes)}</Text>
      </Group>
      {report.bytes > 0 && (
        <div className="usage-bar" aria-hidden="true">
          {report.categories.map((row) => (
            <span
              data-group={row.group}
              key={row.group}
              style={{ width: (row.bytes / report.bytes) * 100 + '%' }}
            />
          ))}
        </div>
      )}
      {report.categories.map((row) => (
        <Group key={row.group} gap="sm">
          <i data-group={row.group} />
          <Text flex={1} size="sm">
            {row.label} · {row.count}
          </Text>
          <Text size="sm">{formatBytes(row.bytes)}</Text>
        </Group>
      ))}
      {!!report.missing && (
        <Text c="red" role="alert" size="sm">
          {report.missing} 个关联附件缺失，请核对原始备份。
        </Text>
      )}
      {report.categories.some(
        (row) => row.group === 'unused' && row.count > report.unused.length,
      ) && (
        <Text size="xs" c="dimmed">
          部分未关联附件仍被草稿使用，已排除在可清理列表外。
        </Text>
      )}
      {report.unused.length > 0 && (
        <AttachmentGallery photos={report.unused.filter((f) => f.type.startsWith('image/'))}>
          <ReviewUnused
            report={report}
            onDone={() => {
              setReport(undefined);
              retry((n) => n + 1);
              onClean();
            }}
          />
        </AttachmentGallery>
      )}
      {!!report.largest.length && (
        <>
          <Text fw={600} size="sm" mt="xs">
            较大的关联附件
          </Text>
          {report.largest.map((file, i) => (
            <Group key={file.id} wrap="nowrap" gap="xs">
              <Text size="xs" c="dimmed">
                {i + 1}
              </Text>
              <Stack gap={1} flex={1} miw={0}>
                <Text size="sm" truncate title={file.name}>
                  {file.name || '附件'}
                </Text>
                <Text size="xs" c="dimmed" truncate title={file.title}>
                  {storageCategories[file.group]} · {file.title}
                </Text>
              </Stack>
              <Text size="xs">{formatBytes(file.size)}</Text>
            </Group>
          ))}
        </>
      )}
      <Text size="xs" c="dimmed">
        预计备份大小约为 {formatBytes(report.estimate)}
        ，包含回收站，不含未关联附件。浏览器估算的本机用量还包括草稿、文字和离线缓存。
      </Text>
    </Stack>
  );
}

function ReviewUnused({
  report,
  onDone,
}: {
  report: Awaited<ReturnType<typeof storageUsage>>;
  onDone: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const open = useOpenAttachment();
  const chosen = report.unused.filter((f) => selected.includes(f.id));
  const total = (files: UnusedFile[]) => formatBytes(files.reduce((n, f) => n + f.size, 0));
  function clean() {
    modals.openConfirmModal({
      title: '永久删除所选附件？',
      centered: true,
      children: (
        <Text size="sm">
          将删除 {chosen.length} 个文件，释放约 {total(chosen)}
          。未关联附件不在完整备份中，删除后无法恢复。
        </Text>
      ),
      labels: { confirm: '永久删除所选', cancel: '取消' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        setBusy(true);
        try {
          await cleanupFiles(chosen, report.epoch);
          clearThumbnails();
          toast('已清理 ' + chosen.length + ' 个附件');
        } catch (e) {
          errorToast(e instanceof Error ? e.message : '清理失败，请重新核对');
        } finally {
          setBusy(false);
          onDone();
        }
      },
    });
  }
  return (
    <details>
      <summary style={{ cursor: 'pointer', color: 'var(--app-accent)', paddingBlock: 10 }}>
        检查可清理附件 · {total(report.unused)}
      </summary>
      <Stack gap="sm">
        <Text size="xs" c="dimmed">
          已排除记录、回收站及草稿正在使用的文件。点文件名预览或下载，勾选后才可清理。
        </Text>
        {report.unused.map((f) => (
          <Group gap="xs" key={f.id} wrap="nowrap">
            <Checkbox
              aria-label={'选择清理：' + f.name}
              checked={selected.includes(f.id)}
              disabled={busy}
              onChange={(e) =>
                setSelected(
                  e.currentTarget.checked
                    ? [...selected, f.id]
                    : selected.filter((id) => id !== f.id),
                )
              }
            />
            <Stack gap={0} flex={1} miw={0}>
              <Button variant="subtle" justify="start" px={0} onClick={() => open(f)}>
                {f.name}
              </Button>
              <Text size="xs" c="dimmed">
                {report.fromMerge.has(f.id) ? '上次合并替换' : '未关联'} · {formatBytes(f.size)}
              </Text>
            </Stack>
          </Group>
        ))}
        <Button
          variant="light"
          color="red"
          loading={busy}
          disabled={!chosen.length}
          onClick={clean}
        >
          清理所选 · {total(chosen)}
        </Button>
      </Stack>
    </details>
  );
}
