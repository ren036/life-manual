import {
  BookOpen,
  FileText,
  NotebookPen,
  Search,
  Settings,
  ShieldCheck,
  Utensils,
} from 'lucide-react';
import type { AppTab } from '../types';
const items = [
  { id: 'recipes', label: '菜谱', icon: Utensils },
  { id: 'documents', label: '资料', icon: FileText },
  { id: 'notes', label: '随记', icon: NotebookPen },
] as const;
export function BottomNav({
  active,
  onChange,
  onSearch,
  counts,
}: {
  active: AppTab;
  onChange: (tab: AppTab) => void;
  onSearch: () => void;
  counts: { recipes: number; documents: number; notes: number };
}) {
  const links = (side: boolean) =>
    items.map(({ id, label, icon: Icon }) => (
      <button
        type="button"
        key={id}
        aria-current={active === id ? 'page' : undefined}
        onClick={() => onChange(id)}
      >
        <Icon size={side ? 19 : 21} strokeWidth={active === id ? 1.9 : 1.5} />
        <span>{label}</span>
        {side && <span className="sidebar-count">{counts[id]}</span>}
      </button>
    ));
  return (
    <>
      <aside className="app-sidebar">
        <button type="button" className="sidebar-brand" onClick={() => onChange('home')}>
          <span className="brand-symbol">
            <BookOpen size={23} strokeWidth={1.6} />
          </span>
          <span>生活手册</span>
        </button>
        <button type="button" className="sidebar-search" onClick={onSearch}>
          <Search size={17} strokeWidth={1.7} aria-hidden="true" />
          <span>搜索全部记录</span>
        </button>
        <nav aria-label="侧栏导航">
          <p className="sidebar-section-label">我的手册</p>
          {links(true)}
          <div className="sidebar-tools">
            <button
              type="button"
              onClick={onSearch}
              aria-current={active === 'records' ? 'page' : undefined}
            >
              <Search size={19} strokeWidth={1.5} aria-hidden="true" />
              <span>全部记录</span>
            </button>
          </div>
        </nav>
        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-settings"
            onClick={() => onChange('profile')}
            aria-current={active === 'profile' || active === 'tasks' ? 'page' : undefined}
          >
            <Settings size={19} strokeWidth={1.5} aria-hidden="true" />
            <span>设置与数据</span>
          </button>
          <div className="sidebar-storage">
            <ShieldCheck size={16} strokeWidth={1.5} />
            <span>本机保存</span>
          </div>
        </div>
      </aside>
      <nav className="mobile-navigation" aria-label="主要导航">
        {links(false)}
      </nav>
    </>
  );
}
