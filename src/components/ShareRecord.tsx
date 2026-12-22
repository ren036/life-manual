import { Drawer } from './BackLayers';
import { Button, Group, Stack, Text, Textarea, Checkbox } from '@mantine/core';
import { Copy, Share2, Download } from 'lucide-react';
import { useState } from 'react';
import { getAttachmentFiles } from '../storage/database';
import { sharingFiles, sharingText } from '../sharing';
import type { Recipe, DocumentItem } from '../types';

export function ShareRecord({ item }: { item: Recipe | DocumentItem }) {
  const [notice, setNotice] = useState('');
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const recipe = 'ingredients' in item;
  const files = sharingFiles(item);
  const content = sharingText(item);
  const canShare = !!navigator.share;
  async function copy() {
    try {
      await navigator.clipboard.writeText(content);
      setNotice('已复制完整文字');
    } catch {
      setNotice('无法复制，请长按上方文字手动复制');
    }
  }
  async function share(ids: string[], download = false) {
    if (busy) return;
    setNotice('');
    setBusy(true);
    try {
      const payload: ShareData = { title: item.title };
      if (!ids.length || recipe) payload.text = content;
      if (ids.length) {
        const sources = await getAttachmentFiles(files.filter((file) => ids.includes(file.id)));
        if (!sources.length || sources.length !== ids.length) throw new Error();
        if (download) {
          const { file, name } = sources[0];
          const link = document.createElement('a');
          link.href = URL.createObjectURL(file);
          link.download = name;
          link.click();
          window.setTimeout(() => URL.revokeObjectURL(link.href), 60000);
          return;
        }
        payload.files = sources.map((entry) => entry.file);
        if (!navigator.canShare?.(payload)) {
          setNotice('当前设备无法直接分享这些文件，请点文件旁的下载按钮。');
          return;
        }
      }
      await navigator.share(payload);
      setOpened(false);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError'))
        setNotice('操作失败，请尝试复制文字或下载附件');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        variant="subtle"
        size="compact-sm"
        leftSection={<Share2 size={15} />}
        onClick={() => {
          setNotice('');
          setSelected([]);
          setOpened(true);
        }}
      >
        分享
      </Button>
      <Drawer
        opened={opened}
        onClose={() => setOpened(false)}
        title={recipe ? '分享菜谱' : '分享资料'}
        position="bottom"
        radius="lg"
        size="min(82dvh,620px)"
        closeButtonProps={{ 'aria-label': '关闭分享' }}
      >
        <Stack maw={600} mx="auto" pb="calc(16px + env(safe-area-inset-bottom))">
          <Textarea label="文字预览" value={content} readOnly autosize minRows={2} maxRows={7} />
          <Group grow>
            <Button leftSection={<Copy size={16} />} variant="light" onClick={copy}>
              复制完整文字
            </Button>
            {canShare && (
              <Button disabled={busy} onClick={() => void share([])}>
                分享文字
              </Button>
            )}
          </Group>
          {notice && (
            <Text role="status" size="sm">
              {notice}
            </Text>
          )}
          {files.length > 0 && (
            <Stack gap="xs">
              <Text fw={600}>{recipe ? '照片与步骤图片' : '资料附件'}</Text>
              {files.map((file) => (
                <Group key={file.id} wrap="nowrap" justify="space-between">
                  {canShare ? (
                    <Checkbox
                      flex={1}
                      style={{ overflowWrap: 'anywhere' }}
                      label={file.name}
                      checked={selected.includes(file.id)}
                      onChange={(e) =>
                        setSelected(
                          e.currentTarget.checked
                            ? [...selected, file.id]
                            : selected.filter((id) => id !== file.id),
                        )
                      }
                    />
                  ) : (
                    <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
                      {file.name}
                    </Text>
                  )}
                  <Button
                    disabled={busy}
                    variant="subtle"
                    aria-label={'下载 ' + file.name}
                    leftSection={<Download size={15} />}
                    onClick={() => void share([file.id], true)}
                  >
                    下载
                  </Button>
                </Group>
              ))}
              {canShare && (
                <Button
                  loading={busy}
                  disabled={!selected.length}
                  onClick={() => void share(selected)}
                >
                  {recipe ? '分享文字与选中图片' : '分享选中的文件'}（{selected.length}）
                </Button>
              )}
            </Stack>
          )}
        </Stack>
      </Drawer>
    </>
  );
}
