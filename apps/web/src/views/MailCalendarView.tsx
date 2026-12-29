import { Calendar, Plus, Search, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ApiClient, CalendarEvent, GmailDetail, GmailSummary } from '../lib/api';
import { t, type Lang } from '../lib/i18n';

interface MailCalendarViewProps {
  api: ApiClient;
  mode: 'demo' | 'live';
  lang: Lang;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'info' | 'error') => void;
}

export function MailCalendarView({ api, mode, lang, onRefresh, onNotify }: MailCalendarViewProps) {
  const [query, setQuery] = useState('in:inbox');
  const [messages, setMessages] = useState<GmailSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [detail, setDetail] = useState<GmailDetail | null>(null);
  const [draftBody, setDraftBody] = useState('');
  const [savingDraft, setSavingDraft] = useState(false);

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [showNewEvent, setShowNewEvent] = useState(false);
  const [evtTitle, setEvtTitle] = useState('');
  const [evtStart, setEvtStart] = useState(() => {
    const d = new Date(Date.now() + 2 * 3600_000);
    d.setMinutes(0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [evtLocation, setEvtLocation] = useState('');

  const loadMail = async (q: string) => {
    try {
      const res = await api.getGmailMessages(q);
      setMessages(res.messages);
      if (res.messages.length > 0 && !res.messages.some((m) => m.id === selectedId)) {
        const preferred = res.messages.find((m) => m.unread) ?? res.messages[0];
        setSelectedId(preferred.id);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  const loadEvents = async () => {
    try {
      const res = await api.getCalendarEvents();
      setEvents(res.events);
    } catch {
      // Errors surface via notification when triggered explicitly.
    }
  };

  useEffect(() => {
    void loadMail(query);
    void loadEvents();
  }, [mode]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    api
      .getGmailMessage(selectedId)
      .then((res) => {
        setDetail(res);
        setDraftBody('');
      })
      .catch((err) => onNotify(err instanceof Error ? err.message : String(err), 'error'));
  }, [selectedId, mode]);

  const extractEmail = (from: string) => {
    const match = from.match(/<([^>]+)>/);
    return match ? match[1] : from;
  };

  const handleSaveDraft = async () => {
    if (!detail || !draftBody.trim()) return;
    setSavingDraft(true);
    try {
      await api.createGmailDraft({
        to: extractEmail(detail.from),
        subject: detail.subject.startsWith('Re:') ? detail.subject : `Re: ${detail.subject}`,
        body: draftBody.trim(),
        threadId: detail.threadId,
      });
      setDraftBody('');
      onNotify(
        lang === 'zh' ? '已安全保存到 Gmail 草稿箱（不会自动发送）' : 'Saved safely to Gmail Drafts'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleCreateEvent = async () => {
    if (!evtTitle.trim() || !evtStart) return;
    const startIso = new Date(evtStart).toISOString();
    const endIso = new Date(new Date(evtStart).getTime() + 45 * 60_000).toISOString();
    try {
      await api.createCalendarEvent({
        summary: evtTitle.trim(),
        start: startIso,
        end: endIso,
        location: evtLocation.trim() || undefined,
      });
      setEvtTitle('');
      setEvtLocation('');
      setShowNewEvent(false);
      await loadEvents();
      await onRefresh();
      onNotify(lang === 'zh' ? '日程已添加' : 'Event added');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">{t(lang, 'mailTitle')}</h1>
        <p className="text-[14px] mt-1" style={{ color: 'var(--ink-secondary)' }}>
          {t(lang, 'mailSubtitle')}
        </p>
      </div>

      {/* Apple Mail-like 2-Pane Reader */}
      <div className="surface-panel overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[460px]">
        {/* Left List Pane */}
        <div
          className="lg:col-span-5 flex flex-col border-b lg:border-b-0 lg:border-r"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="p-3 hairline-b flex gap-2">
            <label htmlFor="mail-search" className="sr-only">
              {t(lang, 'searchMailPlaceholder')}
            </label>
            <input
              id="mail-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void loadMail(query)}
              placeholder={t(lang, 'searchMailPlaceholder')}
              className="field-input flex-1 h-9 px-3 text-[13px]"
            />
            <button
              type="button"
              onClick={() => void loadMail(query)}
              aria-label={t(lang, 'searchBtn')}
              className="btn-secondary h-9 px-2.5 shrink-0"
            >
              <Search size={14} aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto divider-list max-h-[380px] lg:max-h-[520px]">
            {messages.length === 0 && (
              <p className="text-[13px] p-5" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'zh' ? '没有找到匹配的邮件。' : 'No matching messages.'}
              </p>
            )}
            {messages.map((m) => {
              const active = m.id === selectedId;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedId(m.id)}
                  className="w-full p-4 text-left cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--svc-mail-tint)' : 'transparent',
                  }}
                >
                  <div className="flex items-start gap-2">
                    <span
                      className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                      aria-hidden="true"
                      style={{
                        backgroundColor: m.unread ? 'var(--svc-mail-ink)' : 'transparent',
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={`text-[13.5px] truncate ${m.unread ? 'font-semibold' : 'font-medium'}`}
                        >
                          {m.from.split('<')[0].trim() || m.from}
                        </span>
                        <span className="text-[12px] tabular-nums shrink-0" style={{ color: 'var(--ink-muted)' }}>
                          {new Date(m.date).toLocaleDateString()}
                        </span>
                      </div>
                      <div className={`text-[13.5px] truncate mt-0.5 ${m.unread ? 'font-semibold' : ''}`}>
                        {m.subject}
                      </div>
                      <div
                        className="text-[12.5px] truncate mt-1"
                        style={{ color: 'var(--ink-secondary)' }}
                      >
                        {m.snippet}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Reader + Draft Reply Pane */}
        <div className="lg:col-span-7 flex flex-col">
          {detail ? (
            <>
              <div className="p-5 hairline-b">
                <h2 className="text-[16px] font-semibold leading-snug">{detail.subject}</h2>
                <div className="text-[13px] mt-1" style={{ color: 'var(--ink-secondary)' }}>
                  {detail.from}
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-5">
                <pre
                  className="whitespace-pre-wrap text-[14px] leading-relaxed font-sans m-0 max-w-[68ch]"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  {detail.bodyText}
                </pre>
              </div>
              <div className="p-5 hairline-t space-y-3" style={{ backgroundColor: 'var(--bg-canvas)' }}>
                <div
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-medium"
                  style={{
                    backgroundColor: 'var(--svc-drive-tint)',
                    color: 'var(--svc-drive-ink)',
                  }}
                >
                  <ShieldCheck size={14} aria-hidden="true" />
                  {t(lang, 'draftSafety')}
                </div>

                <label htmlFor="mail-draft-body" className="sr-only">
                  {t(lang, 'draftPlaceholder')}
                </label>
                <textarea
                  id="mail-draft-body"
                  rows={3}
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value)}
                  placeholder={t(lang, 'draftPlaceholder')}
                  className="field-input w-full p-3 resize-none"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingDraft || !draftBody.trim()}
                    onClick={() => void handleSaveDraft()}
                    className="btn-primary"
                  >
                    {savingDraft ? t(lang, 'savingDraft') : t(lang, 'saveDraftBtn')}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-8 text-[14px]" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'zh' ? '从左侧选择一封邮件开始阅读。' : 'Select a message from the list to read it.'}
            </div>
          )}
        </div>
      </div>

      {/* Calendar Section */}
      <section className="surface-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold flex items-center gap-2">
            <Calendar size={17} aria-hidden="true" style={{ color: 'var(--svc-mail-ink)' }} />
            {t(lang, 'scheduleHeading')}
          </h2>
          <button
            type="button"
            onClick={() => setShowNewEvent((v) => !v)}
            className="btn-secondary"
          >
            <Plus size={14} aria-hidden="true" />
            {t(lang, 'newEventBtn')}
          </button>
        </div>

        {showNewEvent && (
          <div className="surface-inset p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="sm:col-span-2">
              <label htmlFor="evt-title" className="block text-[12px] font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'zh' ? '日程标题' : 'Event title'}
              </label>
              <input
                id="evt-title"
                type="text"
                value={evtTitle}
                onChange={(e) => setEvtTitle(e.target.value)}
                placeholder={lang === 'zh' ? '例如：周会评审产品原型' : 'e.g. Design review'}
                className="field-input w-full h-9 px-3"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              />
            </div>
            <div>
              <label htmlFor="evt-start" className="block text-[12px] font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'zh' ? '开始时间' : 'Start time'}
              </label>
              <input
                id="evt-start"
                type="datetime-local"
                value={evtStart}
                onChange={(e) => setEvtStart(e.target.value)}
                className="field-input w-full h-9 px-2.5 text-[13px]"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              />
            </div>
            <button
              type="button"
              disabled={!evtTitle.trim()}
              onClick={() => void handleCreateEvent()}
              className="btn-primary h-9"
            >
              {lang === 'zh' ? '添加日程' : 'Create event'}
            </button>
          </div>
        )}

        <div className="divider-list">
          {events.map((evt) => (
            <div key={evt.id} className="py-3 flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-[14px] font-medium">{evt.summary}</div>
                {evt.description && (
                  <p className="text-[13px] mt-0.5 max-w-[65ch]" style={{ color: 'var(--ink-secondary)' }}>
                    {evt.description}
                  </p>
                )}
              </div>
              <div className="text-right text-[12.5px] tabular-nums shrink-0" style={{ color: 'var(--ink-muted)' }}>
                <div>{new Date(evt.start).toLocaleString()}</div>
                {evt.location && <div>{evt.location}</div>}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
