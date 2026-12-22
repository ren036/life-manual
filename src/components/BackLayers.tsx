import {
  Drawer as MantineDrawer,
  Modal as MantineModal,
  type DrawerProps,
  type ModalProps,
} from '@mantine/core';
import { useBackLayer } from '../hooks/useBackLayer';

export function Drawer(props: DrawerProps) {
  useBackLayer(props.opened, props.onClose);
  // Mantine treats compact min() expressions as theme names unless wrapped in calc().
  const { size } = props;
  const height = typeof size === 'string' && size.startsWith('min(') ? `calc(${size})` : size;
  return <MantineDrawer {...props} size={height} />;
}
export function Modal(props: ModalProps) {
  useBackLayer(props.opened, props.onClose);
  return <MantineModal {...props} />;
}
