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
      <PageHeading title="设置" />
      <div className="privacy-note">
        记录只保存在当前设备。换设备或清理浏览器前，记得导出一份备份。
      </div>
      <div className="profile-preferences">
        <Moon size={19} />
        <div>
          <strong>深色外观</strong>
        </div>
        <Switch checked={dark} onChange={onToggleTheme} aria-label="深色外观" />
      </div>
      <h2 className="profile-section-title">手册与数据</h2>
      <SettingsSheet {...settings} open embedded onClose={() => {}} />
    </div>
  );
}
