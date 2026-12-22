import { ActionIcon, Menu } from '@mantine/core';
import { MoreHorizontal, Trash2 } from 'lucide-react';

export function RecordActionsMenu({
  title,
  onDelete,
  disabled = false,
}: {
  title: string;
  onDelete: () => void;
  disabled?: boolean;
}) {
  return (
    <Menu position="bottom-end" withinPortal>
      <Menu.Target>
        <ActionIcon
          variant="subtle"
          color="gray"
          size={44}
          disabled={disabled}
          aria-label={'更多操作：' + title}
        >
          <MoreHorizontal size={21} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item mih={44} color="red" leftSection={<Trash2 size={17} />} onClick={onDelete}>
          移到回收站
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
