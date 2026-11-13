import { BookOpen, FileText, NotebookPen, Search, Settings, Utensils } from 'lucide-react';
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
}: {
  active: AppTab;
  onChange: (tab: AppTab) => void;
  onSearch: () => void;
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
      </button>
    ));
  return (
    <>
      <aside className="app-sidebar">
        <button type="button" className="sidebar-brand" onClick={() => onChange('home')}>
          <BookOpen size={26} strokeWidth={1.5} />
          <span>生活手册</span>
        </button>
        <nav aria-label="侧栏导航">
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
            <button
              type="button"
              onClick={() => onChange('profile')}
              aria-current={active === 'profile' ? 'page' : undefined}
            >
              <Settings size={19} strokeWidth={1.5} aria-hidden="true" />
              <span>设置</span>
            </button>
          </div>
        </nav>
      </aside>
      <nav className="mobile-navigation" aria-label="主要导航">
        {links(false)}
      </nav>
    </>
  );
}
