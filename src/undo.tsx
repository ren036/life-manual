import { Button, Group, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { errorToast, toast, noticeStyle } from './toast';

export function showUndo(
  message: string,
  success: string,
  undo: () => Promise<void>,
  notificationId?: string,
) {
  let id = '';
  id = notifications.show({
    id: notificationId ?? crypto.randomUUID(),
    message: (
      <Group justify="space-between" wrap="nowrap">
        <Text size="sm">{message}</Text>
        <Button
          variant="subtle"
          size="compact-sm"
          onClick={() => {
            void undo()
              .then(() => {
                notifications.hide(id);
                toast(success);
              })
              .catch(() => errorToast('撤销失败，请重试'));
          }}
        >
          撤销
        </Button>
      </Group>
    ),
    ...noticeStyle,
  });
}
