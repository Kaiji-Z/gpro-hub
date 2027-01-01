import { ArrowRight } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HeaderBar } from './components/HeaderBar';
import { Sidebar } from './components/Sidebar';
import { Toast, type ToastMessage } from './components/Toast';
import { ApiClient, type ProRadarReport, type SetupStatus, type UsWebBenefit } from './lib/api';
import { hasOverlayTitlebar, resolveApiBaseUrl } from './lib/bridge';
import { t, type Lang, type PageId } from './lib/i18n';
import { AgentsView } from './views/AgentsView';
import { AgentSurfaceView } from './views/AgentSurfaceView';
import { AntigravityView } from './views/AntigravityView';
import { DriveDocsView } from './views/DriveDocsView';
import { FlowStudioView } from './views/FlowStudioView';
import { HomeView } from './views/HomeView';
import { MailCalendarView } from './views/MailCalendarView';
import { NotebookView } from './views/NotebookView';
import { SetupWizardView } from './views/SetupWizardView';
import { WorkflowsView } from './views/WorkflowsView';

export function App() {
  const [apiBase, setApiBase] = useState<string | null>(null);
  const [page, setPage] = useState<PageId>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Default to Simplified Chinese + sunlit macOS Light Theme
  const [lang, setLang] = useState<Lang>(() =>
    localStorage.getItem('gpro-hub-lang') === 'en' ? 'en' : 'zh'
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('gpro-hub-theme') === 'dark' ? 'dark' : 'light'
  );

  const [radar, setRadar] = useState<ProRadarReport | null>(null);
  const [setup, setSetup] = useState<SetupStatus | null>(null);
  const [usWebBenefits, setUsWebBenefits] = useState<UsWebBenefit[]>([]);
  const [toolCount, setToolCount] = useState<number>(58);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastCounter = useRef(0);
  const overlayTitlebar = hasOverlayTitlebar();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('gpro-hub-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    localStorage.setItem('gpro-hub-lang', lang);
  }, [lang]);

  useEffect(() => {
    resolveApiBaseUrl()
      .then((url) => setApiBase(url))
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  const api = useMemo(() => new ApiClient(apiBase ?? ''), [apiBase]);

  const notify = useCallback((text: string, tone: 'ok' | 'info' | 'error' = 'ok') => {
    const id = ++toastCounter.current;
    setToast({ id, text, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3200);
  }, []);

  const refresh = useCallback(async () => {
    if (apiBase === null) return;
    setLoading(true);
    setError('');
    try {
      const [r, s, surf] = await Promise.all([
        api.getRadar(),
        api.getSetupStatus(),
        api.getAgentSurface(),
      ]);
      setRadar(r);
      setSetup(s);
      setUsWebBenefits(surf.usWebBenefits);
      setToolCount(surf.totalCapabilities);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [api, apiBase]);

  useEffect(() => {
    if (apiBase !== null) {
      void refresh();
    }
  }, [apiBase, refresh]);

  const handleToggleMode = async () => {
    if (!radar || !setup) return;
    if (radar.mode === 'demo' && !setup.canUseLive) {
      setPage('setup');
      notify(
        lang === 'zh'
          ? '请先完成 3 分钟连接向导，再切换到真实账号'
          : 'Complete the 3-minute setup to connect your real account',
        'info'
      );
      return;
    }
    const nextMode = radar.mode === 'demo' ? 'live' : 'demo';
    await api.setMode(nextMode);
    await refresh();
    notify(
      nextMode === 'live'
        ? lang === 'zh' ? '已切换到真实账号' : 'Switched to connected account'
        : lang === 'zh' ? '已切换到体验模式' : 'Switched to demo data'
    );
  };

  return (
    <div
      className="h-full flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--ink-primary)' }}
    >
      <HeaderBar
        mode={radar?.mode ?? 'demo'}
        canUseLive={setup?.canUseLive ?? false}
        isDesktop={overlayTitlebar}
        activePage={page}
        lang={lang}
        theme={theme}
        loading={loading}
        onOpenMenu={() => setMobileMenuOpen(true)}
        onToggleMode={() => void handleToggleMode()}
        onToggleLang={() => setLang((l) => (l === 'zh' ? 'en' : 'zh'))}
        onToggleTheme={() => setTheme((th) => (th === 'light' ? 'dark' : 'light'))}
        onRefresh={() => void refresh()}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <Sidebar
          active={page}
          lang={lang}
          mobileOpen={mobileMenuOpen}
          onSelect={setPage}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <main className="flex-1 overflow-y-auto overflow-x-hidden px-5 py-6 sm:px-7 sm:py-7 lg:px-8 lg:py-8">
          <div className="max-w-[1160px] mx-auto space-y-6">
            {radar?.mode === 'demo' && page !== 'setup' && (
              <div
                className="px-4 py-2.5 rounded-[12px] flex flex-wrap items-center justify-between gap-2 text-[13px]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <span style={{ color: 'var(--ink-secondary)' }}>{t(lang, 'demoNotice')}</span>
                <button
                  type="button"
                  onClick={() => setPage('setup')}
                  className="inline-flex items-center gap-1 font-medium cursor-pointer shrink-0"
                  style={{ color: 'var(--svc-mail-ink)' }}
                >
                  {t(lang, 'demoAction')}
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
              </div>
            )}

            {error && (
              <div
                className="p-4 rounded-[12px] text-[13.5px]"
                style={{
                  backgroundColor: 'var(--danger-tint)',
                  color: 'var(--danger-ink)',
                }}
              >
                {error}
              </div>
            )}

            {!radar && loading && (
              <div className="space-y-4" aria-label="Loading">
                <div className="h-8 w-56 surface-inset animate-pulse" />
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="surface-panel h-36 animate-pulse" />
                  ))}
                </div>
              </div>
            )}

            {radar && page === 'home' && (
              <HomeView
                api={api}
                radar={radar}
                setup={setup}
                usWebBenefits={usWebBenefits}
                lang={lang}
                onNavigate={setPage}
                onNotify={notify}
              />
            )}

            {radar && page === 'workflows' && (
              <WorkflowsView
                api={api}
                radar={radar}
                lang={lang}
                onNotify={notify}
              />
            )}

            {radar && page === 'mail' && (
              <MailCalendarView
                api={api}
                mode={radar.mode}
                lang={lang}
                onNotify={notify}
              />
            )}

            {radar && page === 'drive' && (
              <DriveDocsView
                api={api}
                mode={radar.mode}
                lang={lang}
                onNotify={notify}
              />
            )}

            {radar && page === 'notebook' && (
              <NotebookView
                api={api}
                mode={radar.mode}
                lang={lang}
                onNotify={notify}
              />
            )}

            {radar && page === 'flow' && (
              <FlowStudioView
                flow={radar.flow}
                lang={lang}
                onNotify={notify}
              />
            )}

            {radar && page === 'antigravity' && (
              <AntigravityView
                api={api}
                antigravity={radar.antigravity}
                mode={radar.mode}
                lang={lang}
                remoteUrl={setup?.links.antigravityRemote ?? 'https://antigravity.google/'}
                onNotify={notify}
              />
            )}

            {page === 'surface' && (
              <AgentSurfaceView
                api={api}
                mode={radar?.mode ?? 'demo'}
                lang={lang}
                onNavigate={setPage}
                onNotify={notify}
              />
            )}

            {page === 'setup' && (
              <SetupWizardView
                api={api}
                setup={setup}
                lang={lang}
                onRefresh={refresh}
                onNotify={notify}
              />
            )}

            {page === 'agents' && (
              <AgentsView
                setup={setup}
                toolCount={toolCount}
                lang={lang}
                onNavigate={setPage}
                onNotify={notify}
              />
            )}
          </div>
        </main>
      </div>

      <Toast toast={toast} />
    </div>
  );
}

export default App;
