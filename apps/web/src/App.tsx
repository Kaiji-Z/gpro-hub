import { ArrowRight } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EmailDrawer } from './components/EmailDrawer';
import { HeaderBar } from './components/HeaderBar';
import { Sidebar, type NavTab } from './components/Sidebar';
import { Toast, type ToastMessage } from './components/Toast';
import { ApiClient, type GmailDetail, type ProRadarReport, type SetupStatus } from './lib/api';
import { isTauriDesktop, resolveApiBaseUrl } from './lib/bridge';
import { t, type Lang } from './lib/i18n';
import { OverviewView } from './views/OverviewView';
import { ScenariosView } from './views/ScenariosView';
import { SetupView } from './views/SetupView';
import { WorkspaceView } from './views/WorkspaceView';

export function App() {
  const [apiBase, setApiBase] = useState<string | null>(null);
  const [tab, setTab] = useState<NavTab>('overview');
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('gpro-hub-lang') === 'zh' ? 'zh' : 'en'));
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    localStorage.getItem('gpro-hub-theme') === 'light' ? 'light' : 'dark'
  );
  const [radar, setRadar] = useState<ProRadarReport | null>(null);
  const [setup, setSetup] = useState<SetupStatus | null>(null);
  const [selectedEmail, setSelectedEmail] = useState<GmailDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastCounter = useRef(0);
  const isDesktop = isTauriDesktop();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('gpro-hub-theme', theme);
  }, [theme]);

  useEffect(() => {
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
      const [r, s] = await Promise.all([api.getRadar(), api.getSetupStatus()]);
      setRadar(r);
      setSetup(s);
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
      setTab('setup');
      notify(
        lang === 'zh' ? '请先在向导中导入凭据以启用实时模式' : 'Configure OAuth or Jules key in Setup to enable Live Mode',
        'info'
      );
      return;
    }
    const nextMode = radar.mode === 'demo' ? 'live' : 'demo';
    await api.setMode(nextMode);
    await refresh();
    notify(`Switched to ${nextMode.toUpperCase()} mode`);
  };

  const handleOpenEmail = async (id: string) => {
    try {
      const detail = await api.getGmailMessage(id);
      setSelectedEmail(detail);
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      <HeaderBar
        mode={radar?.mode ?? 'demo'}
        canUseLive={setup?.canUseLive ?? false}
        isDesktop={isDesktop}
        lang={lang}
        theme={theme}
        loading={loading}
        onToggleMode={handleToggleMode}
        onToggleLang={() => setLang((l) => (l === 'en' ? 'zh' : 'en'))}
        onToggleTheme={() => setTheme((th) => (th === 'dark' ? 'light' : 'dark'))}
        onRefresh={() => void refresh()}
      />

      <div className="flex-1 flex min-h-0">
        <Sidebar active={tab} lang={lang} onSelect={setTab} />

        <main className="flex-1 overflow-y-auto px-5 py-5 md:px-7 md:py-6">
          {/* Mobile Tab Bar */}
          <div className="flex md:hidden gap-1.5 mb-4 overflow-x-auto pb-1">
            {(['overview', 'scenarios', 'workspace', 'setup'] as NavTab[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className="px-3 py-1.5 rounded-lg text-[12px] font-medium shrink-0 cursor-pointer"
                style={{
                  backgroundColor: tab === id ? 'var(--bg-card)' : 'transparent',
                  border: '1px solid var(--border-subtle)',
                  color: tab === id ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                {t(
                  lang,
                  id === 'overview'
                    ? 'navOverview'
                    : id === 'scenarios'
                      ? 'navScenarios'
                      : id === 'workspace'
                        ? 'navWorkspace'
                        : 'navSetup'
                )}
              </button>
            ))}
          </div>

          <div className="max-w-[1260px] mx-auto space-y-5">
            {radar?.mode === 'demo' && tab !== 'setup' && (
              <div
                className="px-3.5 py-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2 text-[12px]"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>{t(lang, 'demoBanner')}</span>
                <button
                  type="button"
                  onClick={() => setTab('setup')}
                  className="inline-flex items-center gap-1 font-medium cursor-pointer"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {t(lang, 'demoBannerCta')}
                  <ArrowRight size={12} />
                </button>
              </div>
            )}

            {error && (
              <div
                className="p-4 rounded-xl text-[13px]"
                style={{
                  backgroundColor: 'var(--accent-rose-soft)',
                  color: 'var(--accent-rose)',
                  border: '1px solid var(--accent-rose)',
                }}
              >
                {error}
              </div>
            )}

            {!radar && loading && (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="bento-card h-36 animate-pulse" />
                ))}
              </div>
            )}

            {radar && tab === 'overview' && (
              <OverviewView
                radar={radar}
                lang={lang}
                onOpenEmail={handleOpenEmail}
                onToggleTask={async (id, completed, listId) => {
                  await api.toggleTask(id, completed, listId);
                  await refresh();
                }}
                onCreateTask={async (title) => {
                  await api.createTask({ title });
                  await refresh();
                  notify(lang === 'zh' ? '任务已添加' : 'Task added');
                }}
                onCheckinFlow={async () => {
                  await api.checkinFlow('Daily check-in from Pro Radar');
                  await refresh();
                  notify(lang === 'zh' ? '已记录今日 50 积分打卡' : 'Flow 50-credit check-in recorded');
                }}
                onNotify={notify}
                onGoSetup={() => setTab('setup')}
              />
            )}

            {radar && tab === 'scenarios' && (
              <ScenariosView
                api={api}
                radar={radar}
                lang={lang}
                onRefresh={refresh}
                onNotify={notify}
              />
            )}

            {radar && tab === 'workspace' && (
              <WorkspaceView
                api={api}
                mode={radar.mode}
                lang={lang}
                onOpenEmail={handleOpenEmail}
                onNotify={notify}
              />
            )}

            {tab === 'setup' && (
              <SetupView
                api={api}
                setup={setup}
                lang={lang}
                onRefresh={refresh}
                onNotify={notify}
              />
            )}
          </div>
        </main>
      </div>

      <EmailDrawer
        message={selectedEmail}
        lang={lang}
        onClose={() => setSelectedEmail(null)}
        onSaveDraft={async (payload) => {
          const res = await api.createGmailDraft(payload);
          notify(res.safetyNote);
        }}
      />

      <Toast toast={toast} />
    </div>
  );
}
export default App;
