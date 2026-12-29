import { Menu, Moon, RefreshCw, Sun } from 'lucide-react';
import { t, type Lang, type PageId } from '../lib/i18n';

interface HeaderBarProps {
  mode: 'demo' | 'live';
  canUseLive: boolean;
  /** True only on macOS, where the overlay titlebar needs a traffic-light gutter and drag region. */
  isDesktop: boolean;
  activePage: PageId;
  lang: Lang;
  theme: 'light' | 'dark';
  loading: boolean;
  onOpenMenu: () => void;
  onToggleMode: () => void;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onRefresh: () => void;
}

const PAGE_TITLES: Record<PageId, Parameters<typeof t>[1]> = {
  home: 'navHome',
  workflows: 'navWorkflows',
  mail: 'navMail',
  drive: 'navDrive',
  notebook: 'navNotebook',
  flow: 'navFlow',
  antigravity: 'navAntigravity',
  surface: 'navSurface',
  setup: 'navSetup',
  agents: 'navAgents',
};

export function HeaderBar({
  mode,
  canUseLive,
  isDesktop,
  activePage,
  lang,
  theme,
  loading,
  onOpenMenu,
  onToggleMode,
  onToggleLang,
  onToggleTheme,
  onRefresh,
}: HeaderBarProps) {
  return (
    <header
      data-tauri-drag-region={isDesktop ? '' : undefined}
      className={`h-14 shrink-0 flex items-center justify-between px-4 hairline-b select-none gap-3 ${
        isDesktop ? 'pl-20' : ''
      }`}
      style={{ backgroundColor: 'var(--bg-sidebar)' }}
    >
      <div
        data-tauri-drag-region={isDesktop ? '' : undefined}
        className="flex items-center gap-2.5 min-w-0"
      >
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label={t(lang, 'openMenu')}
          className="lg:hidden btn-quiet h-8 w-8 p-0 shrink-0"
        >
          <Menu size={17} strokeWidth={1.75} aria-hidden="true" />
        </button>

        <div
          className="w-6 h-6 rounded-[7px] flex items-center justify-center text-[13px] font-semibold shrink-0"
          style={{
            backgroundColor: 'var(--cta-bg)',
            color: 'var(--cta-ink)',
          }}
          aria-hidden="true"
        >
          g
        </div>
        <span className="text-[14px] font-semibold tracking-tight shrink-0">gpro-hub</span>
        <span
          className="text-[13px] hidden sm:inline truncate pl-2 ml-1 hairline-l"
          style={{ color: 'var(--ink-muted)' }}
        >
          {t(lang, PAGE_TITLES[activePage])}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleMode}
          title={canUseLive ? undefined : t(lang, 'demoAction')}
          className="h-8 px-2.5 rounded-full text-[12px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
          style={{
            backgroundColor: mode === 'demo' ? 'var(--svc-flow-tint)' : 'var(--svc-drive-tint)',
            color: mode === 'demo' ? 'var(--svc-flow-ink)' : 'var(--svc-drive-ink)',
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            aria-hidden="true"
            style={{
              backgroundColor: mode === 'demo' ? 'var(--svc-flow-ink)' : 'var(--svc-drive-ink)',
            }}
          />
          {mode === 'demo' ? t(lang, 'modeDemo') : t(lang, 'modeLive')}
        </button>

        <button
          type="button"
          onClick={onRefresh}
          aria-label={t(lang, 'refresh')}
          className="btn-quiet h-8 w-8 p-0"
        >
          <RefreshCw
            size={15}
            strokeWidth={1.75}
            aria-hidden="true"
            className={loading ? 'animate-spin' : ''}
          />
        </button>

        <button
          type="button"
          onClick={onToggleLang}
          className="btn-quiet h-8 px-2.5 text-[12px] font-semibold"
        >
          {lang === 'zh' ? 'EN' : '中'}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={t(lang, theme === 'light' ? 'toggleThemeDark' : 'toggleThemeLight')}
          className="btn-quiet h-8 w-8 p-0"
        >
          {theme === 'light' ? (
            <Moon size={15} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Sun size={15} strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </div>
    </header>
  );
}
