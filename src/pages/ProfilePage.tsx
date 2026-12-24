import { Switch } from '@mantine/core';
import { ChevronRight, LockKeyhole, Moon } from 'lucide-react';
import { Link } from 'react-router';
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
      <label className="profile-preferences">
        <Moon size={19} />
        <strong>深色外观</strong>
        <Switch size="md" checked={dark} onChange={onToggleTheme} aria-label="深色外观" />
      </label>
      <h2 className="profile-section-title">隐私与安全</h2>
      <Link className="vault-link" to="/vault?settings" state={{ returnTo: '/profile' }}>
        <LockKeyhole size={18} />
        <strong>密码本</strong>
        <span>主密码与单独备份</span>
        <ChevronRight size={16} />
      </Link>
      <SettingsSheet {...settings} open embedded onClose={() => {}} />
    </div>
  );
}
