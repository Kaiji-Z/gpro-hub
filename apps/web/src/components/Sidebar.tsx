import { Layers, LayoutGrid, Rocket, Shield, SlidersHorizontal } from 'lucide-react';
import { t, type Lang } from '../lib/i18n';

export type NavTab = 'overview' | 'scenarios' | 'workspace' | 'setup';

interface SidebarProps {
  active: NavTab;
  lang: Lang;
  onSelect: (tab: NavTab) => void;
}

const ITEMS: Array<{ id: NavTab; icon: typeof LayoutGrid; labelKey: 'navOverview' | 'navScenarios' | 'navWorkspace' | 'navSetup' }> = [
  { id: 'overview', icon: LayoutGrid, labelKey: 'navOverview' },
  { id: 'scenarios', icon: Rocket, labelKey: 'navScenarios' },
  { id: 'workspace', icon: Layers, labelKey: 'navWorkspace' },
  { id: 'setup', icon: SlidersHorizontal, labelKey: 'navSetup' },
];

export function Sidebar({ active, lang, onSelect }: SidebarProps) {
  return (
    <aside
      className="w-[208px] shrink-0 hidden md:flex flex-col justify-between p-3 hairline-r select-none"
      style={{ backgroundColor: 'var(--bg-rail)' }}
    >
      <nav className="flex flex-col gap-1 mt-1">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium cursor-pointer text-left transition-colors"
              style={{
                backgroundColor: isActive ? 'var(--bg-card)' : 'transparent',
                color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                border: isActive ? '1px solid var(--border-subtle)' : '1px solid transparent',
              }}
            >
              <Icon size={15} style={{ color: isActive ? 'var(--accent-primary)' : 'var(--text-muted)' }} />
              <span>{t(lang, item.labelKey)}</span>
            </button>
          );
        })}
      </nav>

      <div
        className="px-3 py-2.5 rounded-lg flex items-center gap-2 text-[11px]"
        style={{
          backgroundColor: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          color: 'var(--text-muted)',
        }}
      >
        <Shield size={13} style={{ color: 'var(--accent-emerald)' }} />
        <span className="tabular-nums truncate">{t(lang, 'localOnlyBadge')}</span>
      </div>
    </aside>
  );
}
