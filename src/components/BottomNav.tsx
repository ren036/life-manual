import {
  ArrowLeft,
  Camera,
  CookingPot,
  FolderOpen,
  NotebookPen,
  Search,
  Settings,
} from 'lucide-react';
import type { AppTab } from '../types';
const items = [
  { id: 'recipes', label: '菜谱', icon: CookingPot },
  { id: 'documents', label: '资料', icon: FolderOpen },
  { id: 'notes', label: '随记', icon: NotebookPen },
  { id: 'camera', label: '拍照', icon: Camera },
] as const;
type Props = {
  active: AppTab;
  dueSoon: boolean;
  onChange: (tab: AppTab) => void;
  onBack?: () => void;
  backupOverdue: boolean;
  detail: boolean;
};
export function BottomNav({ active, dueSoon, onChange, onBack, backupOverdue, detail }: Props) {
  return (
    <header className="site-header" data-detail={detail || undefined}>
      <div className="site-header-inner">
        <div className="header-start">
          {onBack && (
            <button
              type="button"
              className="header-back"
              aria-label="返回上一页"
              title="返回上一页"
              onClick={onBack}
            >
              <ArrowLeft size={21} aria-hidden="true" />
            </button>
          )}
          <button type="button" className="masthead" onClick={() => onChange('home')}>
            <img src="/icons/reading-cat-192.png" alt="" />
            生活手册
          </button>
        </div>
        <nav className="main-links" aria-label="主要导航">
          {items.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              key={id}
              aria-current={active === id ? 'page' : undefined}
              onClick={() => onChange(id)}
            >
              <Icon size={21} strokeWidth={2} />
              <span className={id === 'documents' && dueSoon ? 'document-dot' : undefined}>
                {label}
              </span>
            </button>
          ))}
        </nav>
        <div className="site-tools">
          <button
            type="button"
            aria-label="搜索全部记录"
            title="搜索全部记录"
            aria-current={active === 'records' ? 'page' : undefined}
            onClick={() => onChange('records')}
          >
            <Search size={19} />
            <span>搜索全部记录</span>
          </button>
          <button
            type="button"
            aria-label={backupOverdue ? '设置，建议备份' : '设置'}
            title="设置与数据"
            aria-current={active === 'profile' || active === 'tasks' ? 'page' : undefined}
            onClick={() => onChange('profile')}
          >
            <Settings size={21} />
            {backupOverdue && <i className="backup-dot" />}
          </button>
        </div>
      </div>
    </header>
  );
}
