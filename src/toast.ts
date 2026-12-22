import { createElement } from 'react';
import { Check, CircleAlert } from 'lucide-react';
import { notifications } from '@mantine/notifications';

export const noticeStyle = {
  color: 'pine',
  radius: 'lg',
  withBorder: true,
  icon: createElement(Check, { size: 17 }),
  autoClose: 5000,
};

export function toast(message: string) {
  // A passive confirmation must expire even if the pointer rests on it.
  const id = notifications.show({
    ...noticeStyle,
    message,
    autoClose: false,
  });
  window.setTimeout(() => notifications.hide(id), 2300);
}

export function errorToast(message: string) {
  notifications.show({
    ...noticeStyle,
    message,
    color: 'red',
    icon: createElement(CircleAlert, { size: 17 }),
    autoClose: 6500,
  });
}
