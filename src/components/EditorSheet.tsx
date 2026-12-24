import { Drawer } from './BackLayers';
import { Box, Button, Group, Stack, Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import { ChevronUp, ChevronDown, Keyboard } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { advanceOnEnter, useEditorKeyboard } from '../hooks/useEditorKeyboard';
import './EditorSheet.css';

// Shared viewport and keyboard handling. Each editor owns its save and discard policy.
export function EditorFrame({
  title,
  locked,
  suspended = false,
  onClose,
  closeLabel,
  children,
  height = '92dvh',
}: {
  height?: string;
  title: ReactNode;
  locked: boolean;
  suspended?: boolean;
  onClose: () => void;
  closeLabel: string;
  children: ReactNode;
}) {
  const { setRoot, viewport, field, previous, next } = useEditorKeyboard();

  return (
    <Drawer
      opened
      onClose={() => {
        if (!locked) onClose();
      }}
      trapFocus={!suspended}
      position="bottom"
      radius="xl"
      size={viewport.keyboard ? viewport.height : `min(${height}, ${viewport.height}px)`}
      title={
        <>
          {title}
          {viewport.keyboard && field && (
            <span className="editor-keys" onMouseDown={(event) => event.preventDefault()}>
              <button
                type="button"
                aria-label="上一项"
                disabled={!previous}
                onClick={() => previous?.focus({ preventScroll: true })}
              >
                <ChevronUp size={21} />
              </button>
              <button
                type="button"
                aria-label="下一项"
                disabled={!next}
                onClick={() => next?.focus({ preventScroll: true })}
              >
                <ChevronDown size={21} />
              </button>
              <button type="button" aria-label="收起键盘" onClick={() => field.blur()}>
                <Keyboard size={18} />
                收起
              </button>
            </span>
          )}
        </>
      }
      classNames={{
        content: viewport.keyboard ? 'editor-sheet editor-sheet--typing' : 'editor-sheet',
        body: 'editor-sheet__body',
        header: 'editor-sheet__header',
      }}
      styles={{
        inner: { top: viewport.top, bottom: 'auto', height: viewport.height },
      }}
      closeButtonProps={{
        disabled: locked,
        size: 44,
        'aria-label': closeLabel,
      }}
      closeOnClickOutside={!locked}
      closeOnEscape={!locked}
      overlayProps={{ backgroundOpacity: 0.42, blur: 3 }}
    >
      <div
        className="editor-sheet__workspace"
        ref={setRoot}
        onKeyDown={(event) => {
          if (viewport.keyboard || window.matchMedia('(pointer: coarse)').matches)
            advanceOnEnter(event);
        }}
      >
        {children}
      </div>
    </Drawer>
  );
}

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
  const [discardError, setDiscardError] = useState('');
  return (
    <EditorFrame
      title={title}
      locked={locked || !draft.ready}
      onClose={onClose}
      suspended={suspended}
      closeLabel="关闭并保留草稿"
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
          <Group
            justify="space-between"
            wrap="nowrap"
            gap="xs"
            className={
              draft.invalidated || draft.conflict || draft.contested || draft.status === 'error'
                ? undefined
                : 'editor-sheet__draft'
            }
          >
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
    </EditorFrame>
  );
}
