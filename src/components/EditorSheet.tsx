import { Drawer } from './BackLayers';
import { Box, Button, Group, Stack, Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import { useEffect, useState, type ReactNode } from 'react';
import './EditorSheet.css';

interface Props {
  title: ReactNode;
  children: ReactNode;
  onClose: () => void;
  onSave: () => void;
  saveLabel: string;
  canSave: boolean;
  busy?: boolean;
  preventDiscard?: boolean;
  suspended?: boolean;
  error?: string;
  color?: string;
  draft: {
    ready: boolean;
    status: 'idle' | 'saving' | 'saved' | 'error';
    restored: boolean;
    contested: boolean;
    invalidated: boolean;
    conflict: boolean;
    recover: () => void;
    dirty: boolean;
    discard: () => Promise<void>;
  };
}

export function EditorSheet({
  title,
  children,
  onClose,
  onSave,
  saveLabel,
  canSave,
  busy = false,
  preventDiscard = false,
  suspended = false,
  error,
  color = 'pine',
  draft,
}: Props) {
  const locked = busy || suspended;
  const [viewport, setViewport] = useState<{ height: number; top: number }>();
  const [discardError, setDiscardError] = useState('');
  useEffect(() => {
    const visual = window.visualViewport;
    if (!visual) return;
    const update = () => setViewport({ height: visual.height, top: visual.offsetTop });
    update();
    visual.addEventListener('resize', update);
    visual.addEventListener('scroll', update);
    return () => {
      visual.removeEventListener('resize', update);
      visual.removeEventListener('scroll', update);
    };
  }, []);

  return (
    <Drawer
      opened
      onClose={onClose}
      trapFocus={!suspended}
      position="bottom"
      radius="xl"
      size={viewport ? `min(92dvh, ${viewport.height}px)` : '92dvh'}
      title={title}
      classNames={{
        content: 'editor-sheet',
        body: 'editor-sheet__body',
        header: 'editor-sheet__header',
      }}
      styles={{
        inner: viewport
          ? { top: viewport.top, bottom: 'auto', height: viewport.height }
          : undefined,
      }}
      closeButtonProps={{
        disabled: locked || !draft.ready,
        size: 44,
        'aria-label': '关闭并保留草稿',
      }}
      closeOnClickOutside={!locked && draft.ready}
      closeOnEscape={!locked && draft.ready}
      overlayProps={{ backgroundOpacity: 0.42, blur: 3 }}
    >
      <form
        className="editor-sheet__form"
        onSubmit={(event) => {
          event.preventDefault();
          if (
            canSave &&
            !locked &&
            draft.ready &&
            !draft.conflict &&
            !draft.contested &&
            !draft.invalidated
          )
            onSave();
        }}
      >
        <Box className="editor-sheet__scroll" inert={draft.conflict}>
          {children}
        </Box>
        <Stack gap={6} className="editor-sheet__footer">
          {draft.conflict && (
            <Stack gap="xs">
              <Text size="sm" role="alert">
                原记录已更改。上方是最新内容，恢复草稿后请核对再保存。
              </Text>
              <Button variant="light" type="button" onClick={draft.recover}>
                恢复草稿并核对
              </Button>
            </Stack>
          )}
          {(error || discardError) && (
            <Text c="red" size="sm" role="alert">
              {error || discardError}
            </Text>
          )}
          <Group justify="space-between" wrap="nowrap" gap="xs">
            {draft.invalidated ? (
              <Text c="red" size="sm" role="alert">
                另一窗口已清空或覆盖数据，无法保存。请复制需要保留的内容后关闭。
              </Text>
            ) : (
              <Text size="xs" c={draft.status === 'error' ? 'red' : 'dimmed'} role="status">
                {!draft.ready
                  ? '正在读取草稿…'
                  : draft.status === 'error'
                    ? draft.contested
                      ? '另一窗口已更改或清空数据。请先复制本次修改，再放弃本窗口的草稿并刷新。'
                      : '草稿未能保存，请先保存记录再关闭'
                    : draft.status === 'saving'
                      ? '正在保留草稿…'
                      : draft.dirty
                        ? draft.restored
                          ? '已恢复草稿，可继续填写'
                          : '草稿已保存在本机'
                        : ''}
              </Text>
            )}
            {!draft.invalidated && (draft.dirty || draft.conflict) && (
              <Button
                type="button"
                variant="subtle"
                color="gray"
                size="compact-sm"
                mih={44}
                disabled={locked || preventDiscard}
                onClick={() =>
                  modals.openConfirmModal({
                    title: '放弃这份草稿？',
                    centered: true,
                    zIndex: 500,
                    children: (
                      <Text size="sm">
                        本次未保存的文字和新增附件会被清除，已保存的记录不受影响。
                      </Text>
                    ),
                    labels: { confirm: '放弃草稿', cancel: '继续填写' },
                    confirmProps: { color: 'red' },
                    onConfirm: () => {
                      void draft.discard().catch(() => setDiscardError('草稿清除失败，请重试。'));
                    },
                  })
                }
              >
                放弃草稿
              </Button>
            )}
          </Group>
          <Button
            type="submit"
            fullWidth
            size="md"
            mih={46}
            color={color}
            loading={busy}
            disabled={
              draft.invalidated ||
              draft.contested ||
              draft.conflict ||
              locked ||
              !canSave ||
              !draft.ready
            }
          >
            {saveLabel}
          </Button>
        </Stack>
      </form>
    </Drawer>
  );
}
