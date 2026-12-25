import { Checkbox, NativeSelect, Radio, Stack, Text } from '@mantine/core';
import { SecretInput } from './SecretInput';
import { useState, useMemo, useRef } from 'react';
import { unlockVault } from '../vault';
import { newBookmarks } from '../bookmarks';
import { favoritePhotoKey, photoPlanKey } from '../preferences';
import type { EditorData } from '../storage/personalBackup';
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
  localVault,
  editors,
}: {
  backup: LifeManualBackup;
  localBackup: LifeManualBackup;
  now: number;
  options: ImportOptions;
  localVault: string | null;
  editors: EditorData;
}) {
  const extra = source.personal;
  const links = extra?.bookmarks;
  const addedLinks = useMemo(
    () => newBookmarks(editors.bookmarks ?? [], links ?? []).length,
    [editors, links],
  );
  const ciphertext = extra?.vault?.ciphertext;
  const [restore, setRestore] = useState(!!options.restoreVault);
  const currentPassword = useRef('');
  const backupPassword = useRef('');
  function selectVault(enabled: boolean) {
    options.restoreVault = enabled;
    setRestore(enabled);
    currentPassword.current = '';
    backupPassword.current = '';
    options.verifyVaultPasswords =
      enabled && localVault && ciphertext
        ? async () => {
            const current = currentPassword.current,
              incoming = backupPassword.current;
            currentPassword.current = '';
            backupPassword.current = '';
            if (!current || !incoming) throw new Error('替换密码本需要填写两份主密码');
            await unlockVault(localVault, current);
            await unlockVault(ciphertext, incoming);
          }
        : undefined;
  }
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
          {links && `、${links.length} 个网址`}
        </Text>
      </div>
      {extra ? (
        <Stack gap="xs">
          <Text size="sm">
            {extra.drafts.length} 份草稿 · 采购清单 {extra.shopping?.items.length ?? 0} 项 ·
            摄影收藏 {extra.preferences[favoritePhotoKey]?.length ?? 0} 张 · 想拍{' '}
            {extra.preferences[photoPlanKey]?.length ?? 0} 张
          </Text>
          {ciphertext && ciphertext !== localVault ? (
            <>
              <Checkbox
                checked={restore}
                onChange={(e) => selectVault(e.currentTarget.checked)}
                label={localVault ? '替换本机密码本（无法撤销）' : '恢复加密密码本'}
              />
              {restore && localVault && (
                <>
                  <SecretInput
                    label="本机主密码"
                    autoComplete="off"
                    onChange={(e) => {
                      currentPassword.current = e.currentTarget.value;
                    }}
                  />
                  <SecretInput
                    label="备份时的主密码"
                    autoComplete="off"
                    onChange={(e) => {
                      backupPassword.current = e.currentTarget.value;
                    }}
                  />
                </>
              )}
              <Text size="xs" c="dimmed">
                {restore ? '恢复后需用备份时的主密码解锁。' : '跳过密码本，本机密码本不变。'}
              </Text>
            </>
          ) : (
            <Text size="xs" c="dimmed">
              {ciphertext ? '加密密码本与本机相同。' : '备份中没有密码本，本机密码本不变。'}
            </Text>
          )}
        </Stack>
      ) : (
        <Text size="xs" c="dimmed">
          旧版备份不包含密码本、草稿、采购清单和偏好设置。
        </Text>
      )}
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
      {links === undefined && !!editors.bookmarks?.length && (
        <Text size="xs" c="dimmed">
          这份备份不含网址收藏，本机收藏将保留。
        </Text>
      )}
      {mode === 'merge' ? (
        <>
          <Text size="sm" fw={600} role="status">
            新增 {added + addedLinks} 条 · 相同 {identical.size} 条 · 冲突 {conflicts.size} 条
          </Text>
          {!!links?.length && (
            <Text size="xs" c="dimmed">
              网址新增 {addedLinks} 个，跳过 {links.length - addedLinks}{' '}
              个重复项。同一条收藏或相同网址以本机为准。
            </Text>
          )}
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
            {extra
              ? '合并摄影收藏、想拍清单和历史记录。同名草稿、已有采购清单和外观设置以本机为准。'
              : '合并不会清除本机草稿和采购清单。'}
            同时保留记录时，备份版本会另存为副本。
          </Text>
        </>
      ) : (
        <>
          <Text size="sm" c="red" role="alert">
            本机记录和附件将被备份替换。
            {links &&
              `本机 ${editors.bookmarks?.length ?? 0} 个网址将替换为备份中的 ${links.length} 个。`}
            {extra
              ? '摄影收藏、想拍清单、历史记录和外观设置也会替换。未勾选保留的草稿和采购清单将以备份为准。'
              : '旧版备份不含草稿和采购清单，未勾选的内容会清除。'}
            此操作无法撤销。
          </Text>
          <Checkbox
            label={`保留本机编辑草稿（${editors.drafts.length} 份）`}
            defaultChecked={options.keepDrafts}
            onChange={(e) => (options.keepDrafts = e.currentTarget.checked)}
          />
          <Checkbox
            label={`保留本机采购清单（${editors.shopping?.items.length ?? 0} 项）`}
            defaultChecked={options.keepShopping}
            onChange={(e) => (options.keepShopping = e.currentTarget.checked)}
          />
        </>
      )}
    </Stack>
  );
}
