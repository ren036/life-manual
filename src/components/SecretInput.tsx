import { PasswordInput, type PasswordInputProps } from '@mantine/core';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

// Hide revealed values without destroying the draft or ending the unlocked session.
export function useSecretVisibility() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const mask = () => {
      if (document.hidden) flushSync(() => setVisible(false));
    };
    document.addEventListener('visibilitychange', mask);
    return () => document.removeEventListener('visibilitychange', mask);
  }, []);
  return [visible, setVisible] as const;
}

export function SecretInput(props: PasswordInputProps) {
  const [visible, setVisible] = useSecretVisibility();
  return <PasswordInput {...props} visible={visible} onVisibilityChange={setVisible} />;
}
