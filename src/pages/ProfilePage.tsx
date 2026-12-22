import { Switch } from '@mantine/core';
import { Moon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { SettingsSheet } from '../components/SettingsSheet';
import { PageHeading } from '../components/PageHeading';
interface Props {
  dark: boolean;
  onToggleTheme: () => void;
  settings: Omit<ComponentProps<typeof SettingsSheet>, 'open' | 'onClose' | 'embedded'>;
}
export function ProfilePage({ dark, onToggleTheme, settings }: Props) {
  return (
    <div className="profile-page">
      <PageHeading title="设置与数据" />
      <h2 className="profile-section-title">外观</h2>
      <div className="profile-preferences">
        <Moon size={19} />
        <div>
          <strong>深色外观</strong>
        </div>
        <Switch size="md" checked={dark} onChange={onToggleTheme} aria-label="深色外观" />
      </div>
      <h2 className="profile-section-title">设备与存储</h2>
      <SettingsSheet {...settings} open embedded onClose={() => {}} />
    </div>
  );
}
