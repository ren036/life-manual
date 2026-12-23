import { Checkbox, NativeSelect, Radio, Stack, Text } from '@mantine/core';
import { useState, useMemo } from 'react';
import {
  type BackupItem,
  type Decision,
  type ImportOptions,
  type LifeManualBackup,
  previewMerge,
  prepareTrash,
  conflictChanges,
  privateConflict,
} from '../storage/backupPlan';

const decisions = [
  { value: 'local', label: '保留本机' },
  { value: 'backup', label: '使用备份' },
  { value: 'both', label: '同时保留' },
];

function summary(item: BackupItem, hide = false) {
  if (hide) return item.title + ' · 预览已隐藏';
  const detail =
    'content' in item
      ? [item.content, item.mood]
      : 'ingredients' in item
        ? [
            item.ingredients.join('、'),
            item.notes,
            item.category,
            item.favorite ? '已收藏' : '',
            item.cookingRecords?.length ? '下厨 ' + item.cookingRecords.length + ' 次' : '',
          ]
        : 'description' in item
          ? [item.description, item.category, item.expiryDate]
          : [item.notes, item.dueDate];
  const description = detail.filter(Boolean).join(' · ');
  return (
    (item.deletedAt !== undefined ? '回收站 · ' : '') +
    item.title +
    (description ? ' · ' + description.slice(0, 65) + (description.length > 65 ? '…' : '') : '')
  );
}

export function ImportPreview({
  backup: source,
  localBackup,
  now,
  options,
}: {
  backup: LifeManualBackup;
  localBackup: LifeManualBackup;
  now: number;
  options: ImportOptions;
}) {
  const [mode, setMode] = useState(options.mode);
  const [choices, setChoices] = useState(options.choices);
  const [renew, setRenew] = useState(false);
  const { backup, count } = useMemo(() => prepareTrash(source, now, renew), [source, now, renew]);
  const { conflicts, identical, added, differentFiles } = useMemo(
    () => previewMerge(localBackup, backup),
    [localBackup, backup],
  );
  const all = [...conflicts.keys()];
  const first = choices.get(all[0]) ?? 'local';
  const common = all.every((key) => (choices.get(key) ?? 'local') === first) ? first : '';
  function choose(keys: string[], decision: Decision) {
    const next = new Map(choices);
    keys.forEach((key) => next.set(key, decision));
    options.choices = next;
    setChoices(next);
  }
  return (
    <Stack gap="md">
      <div>
        <Text fw={600} size="sm">
          {new Date(backup.exportedAt).toLocaleString('zh-CN')} 的备份
        </Text>
        <Text size="sm" c="dimmed">
          {backup.recipes.length} 道菜谱、{backup.documents.length} 份资料、{backup.notes.length}{' '}
          条随记、{backup.tasks.length} 个待办、{backup.attachments.length} 个附件
        </Text>
      </div>
      {!!count && (
        <Stack gap="xs">
          <Text size="sm" c="orange.9">
            {count} 条回收站记录已过期，
            {renew ? '将重新保留 30 天。' : '默认跳过，不计入上方数量。'}
          </Text>
          <Checkbox
            label="把过期记录放回回收站并保留 30 天"
            checked={renew}
            onChange={(e) => {
              options.renewExpired = e.currentTarget.checked;
              setRenew(e.currentTarget.checked);
            }}
          />
        </Stack>
      )}
      <Radio.Group
        value={mode}
        onChange={(value) => {
          options.mode = value as ImportOptions['mode'];
          setMode(options.mode);
        }}
      >
        <Stack gap="sm">
          <Radio value="merge" label="合并导入，保留本机其他内容" />
          <Radio value="replace" label="覆盖导入，替换全部记录和回收站" />
        </Stack>
      </Radio.Group>
      {mode === 'merge' ? (
        <>
          <Text size="sm" fw={600} role="status">
            新增 {added} 条 · 相同 {identical.size} 条 · 冲突 {conflicts.size} 条
          </Text>
          {!!conflicts.size && (
            <>
              <NativeSelect
                label="冲突处理方式"
                value={common}
                data={
                  common
                    ? decisions
                    : [{ value: '', label: '逐条选择', disabled: true }, ...decisions]
                }
                onChange={(event) => choose(all, event.currentTarget.value as Decision)}
              />
              <details>
                <summary style={{ cursor: 'pointer' }}>逐条核对冲突（{conflicts.size}）</summary>
                <Stack gap="md" mt="sm" mah="32dvh" style={{ overflowY: 'auto' }}>
                  {[...conflicts].map(([key, { kind, local, backup: item }]) => (
                    <Stack key={key} gap={4} style={{ overflowWrap: 'anywhere' }}>
                      <Text size="xs">本机 · {summary(local, privateConflict(local, item))}</Text>
                      <Text size="xs" c="dimmed">
                        备份 · {summary(item, privateConflict(local, item))}
                      </Text>
                      {conflictChanges(local, item, differentFiles).map((change, i) => (
                        <details key={i}>
                          <summary
                            style={{ cursor: 'pointer', fontSize: 14, color: 'var(--app-accent)' }}
                          >
                            {change.label}有变化
                          </summary>
                          <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
                            本机 · {change.before}
                          </Text>
                          <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
                            备份 · {change.after}
                          </Text>
                        </details>
                      ))}
                      <NativeSelect
                        aria-label={kind + ' · ' + local.title}
                        data={decisions}
                        value={choices.get(key) ?? 'local'}
                        onChange={(e) => choose([key], e.currentTarget.value as Decision)}
                      />
                    </Stack>
                  ))}
                </Stack>
              </details>
            </>
          )}
          <Text size="xs" c="dimmed">
            合并不会清除本机草稿和采购清单。同时保留时，备份版本会另存为副本。
          </Text>
        </>
      ) : (
        <>
          <Text size="sm" c="red" role="alert">
            本机记录和附件将被备份替换。备份不含草稿和采购清单，未勾选的内容会清除，无法撤销。
          </Text>
          <Checkbox
            label="保留本机编辑草稿"
            defaultChecked={options.keepDrafts}
            onChange={(e) => (options.keepDrafts = e.currentTarget.checked)}
          />
          <Checkbox
            label="保留本机采购清单"
            defaultChecked={options.keepShopping}
            onChange={(e) => (options.keepShopping = e.currentTarget.checked)}
          />
        </>
      )}
    </Stack>
  );
}
