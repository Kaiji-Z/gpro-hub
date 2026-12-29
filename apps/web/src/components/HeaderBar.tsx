import { Moon, RefreshCw, Sun } from 'lucide-react';
import { t, type Lang } from '../lib/i18n';

interface HeaderBarProps {
  mode: 'demo' | 'live';
  canUseLive: boolean;
  isDesktop: boolean;
  lang: Lang;
  theme: 'dark' | 'light';
  loading: boolean;
  onToggleMode: () => void;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onRefresh: () => void;
}

export function HeaderBar({
  mode,
  canUseLive,
  isDesktop,
  lang,
  theme,
  loading,
  onToggleMode,
  onToggleLang,
  onToggleTheme,
  onRefresh,
}: HeaderBarProps) {
  return (
    <header
      data-tauri-drag-region={isDesktop ? '' : undefined}
      className={`h-13 shrink-0 flex items-center justify-between px-4 hairline-b select-none ${
        isDesktop ? 'pl-20' : ''
      }`}
      style={{ backgroundColor: 'var(--bg-rail)' }}
    >
      <div
        data-tauri-drag-region={isDesktop ? '' : undefined}
        className="flex items-center gap-2.5 min-w-0"
      >
        <div
          className="w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold tracking-tight shrink-0"
          style={{
            backgroundColor: 'var(--text-primary)',
            color: 'var(--bg-canvas)',
          }}
        >
          g
        </div>
        <span className="font-semibold text-[13.5px] tracking-tight truncate">gpro-hub</span>
        <span
          className="text-[11px] hidden sm:inline truncate"
          style={{ color: 'var(--text-muted)' }}
        >
          {t(lang, 'brandSubtitle')}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleMode}
          title={canUseLive ? 'Switch Demo / Live mode' : 'Configure Live credentials in Setup'}
          className="h-7 px-2.5 rounded-full text-[11.5px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
          style={{
            backgroundColor:
              mode === 'demo' ? 'var(--accent-amber-soft)' : 'var(--accent-emerald-soft)',
            color: mode === 'demo' ? 'var(--accent-amber)' : 'var(--accent-emerald)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{
              backgroundColor: mode === 'demo' ? 'var(--accent-amber)' : 'var(--accent-emerald)',
            }}
          />
          {mode === 'demo' ? t(lang, 'modeDemo') : t(lang, 'modeLive')}
        </button>

        <button
          type="button"
          onClick={onRefresh}
          aria-label={t(lang, 'refresh')}
          className="h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer"
          style={{
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-secondary)',
            backgroundColor: 'var(--bg-card)',
          }}
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
        </button>

        <button
          type="button"
          onClick={onToggleLang}
          className="h-7 px-2.5 rounded-lg text-[11.5px] font-medium cursor-pointer"
          style={{
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-secondary)',
            backgroundColor: 'var(--bg-card)',
          }}
        >
          {lang === 'en' ? '中文' : 'EN'}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Toggle theme"
          className="h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer"
          style={{
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-secondary)',
            backgroundColor: 'var(--bg-card)',
          }}
        >
          {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
        </button>
      </div>
    </header>
  );
}
