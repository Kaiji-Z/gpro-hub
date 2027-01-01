import { Calendar, Search, ShieldCheck, Video } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AskAgentCard } from '../components/AskAgentCard';
import type { ApiClient, CalendarEvent, GmailDetail, GmailSummary } from '../lib/api';
import { openExternal } from '../lib/bridge';
import { t, type Lang } from '../lib/i18n';

interface MailCalendarViewProps {
  api: ApiClient;
  mode: 'demo' | 'live';
  lang: Lang;
  onNotify: (msg: string, tone?: 'ok' | 'info' | 'error') => void;
}

export function MailCalendarView({ api, mode, lang, onNotify }: MailCalendarViewProps) {
  const [query, setQuery] = useState('in:inbox');
  const [messages, setMessages] = useState<GmailSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [detail, setDetail] = useState<GmailDetail | null>(null);
  const [events, setEvents] = useState<CalendarEvent[]>([]);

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
      .then((res) => setDetail(res))
      .catch((err) => onNotify(err instanceof Error ? err.message : String(err), 'error'));
  }, [selectedId, mode]);

  const extractEmail = (from: string) => {
    const match = from.match(/<([^>]+)>/);
    return match ? match[1] : from;
  };

  const draftCli = detail
    ? `gpro-hub gmail draft --to "${extractEmail(detail.from)}" --subject "${detail.subject.startsWith('Re:') ? detail.subject : `Re: ${detail.subject}`}" --thread-id "${detail.threadId}" --body "<reply>" --dry-run`
    : 'gpro-hub gmail draft --to "<email>" --subject "Re: ..." --body "<reply>" --dry-run';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">{t(lang, 'mailTitle')}</h1>
        <p className="text-[14px] mt-1 max-w-[70ch]" style={{ color: 'var(--ink-secondary)' }}>
          {t(lang, 'mailSubtitle')}
        </p>
      </div>

      {/* Read-only 2-Pane Mail Reader */}
      <div className="surface-panel overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[420px]">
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

          <div className="flex-1 overflow-y-auto divider-list max-h-[380px] lg:max-h-[480px]">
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

        <div className="lg:col-span-7 flex flex-col">
          {detail ? (
            <>
              <div className="p-5 hairline-b space-y-2">
                <h2 className="text-[16px] font-semibold leading-snug">{detail.subject}</h2>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px]" style={{ color: 'var(--ink-secondary)' }}>
                    {detail.from}
                  </span>
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-medium"
                    style={{
                      backgroundColor: 'var(--svc-drive-tint)',
                      color: 'var(--svc-drive-ink)',
                    }}
                  >
                    <ShieldCheck size={13} aria-hidden="true" />
                    {t(lang, 'draftSafety')}
                  </span>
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
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-8 text-[14px]" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'zh' ? '从左侧选择一封邮件开始阅读。' : 'Select a message from the list to read it.'}
            </div>
          )}
        </div>
      </div>

      {/* Upcoming Schedule (Read-only) */}
      <section className="surface-panel p-5 space-y-4">
        <h2 className="text-[16px] font-semibold flex items-center gap-2">
          <Calendar size={17} aria-hidden="true" style={{ color: 'var(--svc-mail-ink)' }} />
          {t(lang, 'scheduleHeading')}
        </h2>

        <div className="divider-list">
          {events.map((evt) => (
            <div key={evt.id} className="py-3 flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="text-[14px] font-medium">{evt.summary}</div>
                {evt.description && (
                  <p className="text-[13px] max-w-[65ch]" style={{ color: 'var(--ink-secondary)' }}>
                    {evt.description}
                  </p>
                )}
                {evt.meetLink && (
                  <button
                    type="button"
                    onClick={() => void openExternal(evt.meetLink!)}
                    className="inline-flex items-center gap-1.5 text-[12px] font-medium cursor-pointer"
                    style={{ color: 'var(--svc-mail-ink)' }}
                  >
                    <Video size={13} aria-hidden="true" />
                    {lang === 'zh' ? '在 Chrome 打开 Google Meet' : 'Join Google Meet in Chrome'}
                  </button>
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

      <AskAgentCard
        lang={lang}
        onNotify={onNotify}
        commands={[
          {
            label: lang === 'zh' ? '安全起草邮件回复（默认仅草稿，发送需显式确认）' : 'Create a draft reply (draft-first; send needs confirmation)',
            cli: draftCli,
            mcp: 'gpro_gmail_create_draft',
          },
          {
            label: lang === 'zh' ? '新建日程并附加 Google Meet' : 'Create Calendar event with Google Meet',
            cli: 'gpro-hub calendar create --summary "Sync" --start "2026-12-30T10:00:00Z" --end "2026-12-30T10:45:00Z" --meet --dry-run',
            mcp: 'gpro_calendar_create',
          },
          {
            label: lang === 'zh' ? '创建独立 Google Meet 会议链接' : 'Create standalone Meet space',
            cli: 'gpro-hub meet create --title "Quick Sync" --dry-run',
            mcp: 'gpro_meet_create',
          },
          {
            label: lang === 'zh' ? '查询近期联系人出生日期' : 'Check upcoming contact birthdays',
            cli: 'gpro-hub people birthdays --days 30 --json',
            mcp: 'gpro_people_birthdays',
          },
        ]}
      />
    </div>
  );
}
