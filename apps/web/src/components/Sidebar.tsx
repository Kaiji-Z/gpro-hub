import {
  BookOpen,
  Bot,
  Film,
  Gauge,
  HardDrive,
  Home,
  Layers,
  Mail,
  ShieldCheck,
  SlidersHorizontal,
  Workflow,
  X,
} from 'lucide-react';
import { t, type CopyKey, type Lang, type PageId } from '../lib/i18n';

interface SidebarProps {
  active: PageId;
  lang: Lang;
  mobileOpen: boolean;
  onSelect: (page: PageId) => void;
  onCloseMobile: () => void;
}

interface NavGroup {
  labelKey: CopyKey;
  items: Array<{ id: PageId; icon: typeof Home; labelKey: CopyKey; accentVar?: string }>;
}

const GROUPS: NavGroup[] = [
  {
    labelKey: 'groupStart',
    items: [
      { id: 'home', icon: Home, labelKey: 'navHome' },
      { id: 'workflows', icon: Workflow, labelKey: 'navWorkflows' },
    ],
  },
  {
    labelKey: 'groupProducts',
    items: [
      { id: 'mail', icon: Mail, labelKey: 'navMail', accentVar: '--svc-mail-ink' },
      { id: 'drive', icon: HardDrive, labelKey: 'navDrive', accentVar: '--svc-drive-ink' },
      { id: 'notebook', icon: BookOpen, labelKey: 'navNotebook', accentVar: '--svc-notebook-ink' },
      { id: 'flow', icon: Film, labelKey: 'navFlow', accentVar: '--svc-flow-ink' },
      { id: 'antigravity', icon: Gauge, labelKey: 'navAntigravity', accentVar: '--svc-agy-ink' },
    ],
  },
  {
    labelKey: 'groupConfig',
    items: [
      { id: 'surface', icon: Layers, labelKey: 'navSurface', accentVar: '--svc-agy-ink' },
      { id: 'setup', icon: SlidersHorizontal, labelKey: 'navSetup' },
      { id: 'agents', icon: Bot, labelKey: 'navAgents' },
    ],
  },
];

function SidebarBody({
  active,
  lang,
  onSelect,
}: {
  active: PageId;
  lang: Lang;
  onSelect: (page: PageId) => void;
}) {
  return (
    <div className="flex flex-col justify-between h-full px-3 py-4 overflow-y-auto">
      <div className="space-y-5">
        {GROUPS.map((group) => (
          <div key={group.labelKey}>
            <div
              className="px-2.5 mb-1.5 text-[12px] font-medium"
              style={{ color: 'var(--ink-muted)' }}
            >
              {t(lang, group.labelKey)}
            </div>
            <nav className="space-y-0.5" aria-label={t(lang, group.labelKey)}>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => onSelect(item.id)}
                    className="w-full flex items-center gap-2.5 px-2.5 h-9 rounded-[10px] text-[13.5px] text-left cursor-pointer transition-colors"
                    style={{
                      backgroundColor: isActive ? 'var(--bg-surface)' : 'transparent',
                      color: isActive ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                      fontWeight: isActive ? 600 : 500,
                      border: isActive ? '1px solid var(--border-hairline)' : '1px solid transparent',
                      boxShadow: isActive ? 'var(--shadow-card)' : 'none',
                    }}
                  >
                    <Icon
                      size={16}
                      strokeWidth={1.75}
                      aria-hidden="true"
                      style={{
                        color: isActive
                          ? item.accentVar
                            ? `var(${item.accentVar})`
                            : 'var(--ink-primary)'
                          : 'var(--ink-muted)',
                      }}
                    />
                    <span className="truncate">{t(lang, item.labelKey)}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        ))}
      </div>

      <div
        className="mt-6 px-3 py-2.5 rounded-[10px] flex items-center gap-2 text-[12px]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-hairline)',
          color: 'var(--ink-secondary)',
        }}
      >
        <ShieldCheck
          size={15}
          strokeWidth={1.75}
          aria-hidden="true"
          style={{ color: 'var(--svc-drive-ink)', flexShrink: 0 }}
        />
        <span className="truncate">{t(lang, 'localPrivacy')}</span>
      </div>
    </div>
  );
}

export function Sidebar({ active, lang, mobileOpen, onSelect, onCloseMobile }: SidebarProps) {
  return (
    <>
      {/* Desktop docked rail (>= 1024px) */}
      <aside
        className="hidden lg:block w-[236px] shrink-0 hairline-r select-none"
        style={{ backgroundColor: 'var(--bg-sidebar)' }}
      >
        <SidebarBody active={active} lang={lang} onSelect={onSelect} />
      </aside>

      {/* Collapsible drawer for split-pane / narrow windows (< 1024px) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            className="relative z-10 w-[264px] max-w-[82vw] h-full flex flex-col hairline-r"
            style={{
              backgroundColor: 'var(--bg-sidebar)',
              boxShadow: 'var(--shadow-overlay)',
            }}
          >
            <div className="h-14 px-4 flex items-center justify-between hairline-b shrink-0">
              <span className="text-[14px] font-semibold">gpro-hub</span>
              <button
                type="button"
                aria-label={t(lang, 'closeMenu')}
                onClick={onCloseMobile}
                className="btn-quiet h-8 w-8 p-0"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 min-h-0">
              <SidebarBody
                active={active}
                lang={lang}
                onSelect={(page) => {
                  onSelect(page);
                  onCloseMobile();
                }}
              />
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
