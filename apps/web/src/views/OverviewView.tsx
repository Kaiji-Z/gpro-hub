import {
  Activity,
  Calendar,
  Check,
  ExternalLink,
  FolderOpen,
  GitPullRequest,
  HardDrive,
  Mail,
  Plus,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useState } from 'react';
import { formatBytes, formatCountdown, type ProRadarReport } from '../lib/api';
import { openExternal, openLocalFolder } from '../lib/bridge';
import { t, type Lang } from '../lib/i18n';

interface OverviewViewProps {
  radar: ProRadarReport;
  lang: Lang;
  onOpenEmail: (id: string) => void;
  onToggleTask: (id: string, completed: boolean, taskListId?: string) => Promise<void>;
  onCreateTask: (title: string) => Promise<void>;
  onCheckinFlow: () => Promise<void>;
  onNotify: (msg: string) => void;
  onGoSetup: () => void;
}

function statusDotColor(status: string): string {
  if (status === 'connected') return 'var(--accent-emerald)';
  if (status === 'demo') return 'var(--accent-primary)';
  if (status === 'warning') return 'var(--accent-amber)';
  if (status === 'error') return 'var(--accent-rose)';
  return 'var(--text-muted)';
}

export function OverviewView({
  radar,
  lang,
  onOpenEmail,
  onToggleTask,
  onCreateTask,
  onCheckinFlow,
  onNotify,
  onGoSetup,
}: OverviewViewProps) {
  const [newTask, setNewTask] = useState('');
  const [addingTask, setAddingTask] = useState(false);

  const gemini5h = radar.antigravity.buckets.find((b) => b.id === 'gemini-5h');
  const geminiWeekly = radar.antigravity.buckets.find((b) => b.id === 'gemini-weekly');
  const p3FiveH = radar.antigravity.buckets.find((b) => b.id === '3p-5h');

  const healthyCount = radar.services.filter(
    (s) => s.status === 'connected' || s.status === 'demo'
  ).length;

  const quota = radar.driveQuota;
  const drivePct = quota && quota.limitBytes > 0 ? (quota.usageInDriveBytes / quota.limitBytes) * 100 : 0;
  const photosPct = quota && quota.limitBytes > 0 ? (quota.usageInPhotosBytes / quota.limitBytes) * 100 : 0;
  const gmailPct = quota && quota.limitBytes > 0 ? (quota.usageInGmailBytes / quota.limitBytes) * 100 : 0;

  const handleAddTask = async () => {
    const title = newTask.trim();
    if (!title) return;
    setAddingTask(true);
    try {
      await onCreateTask(title);
      setNewTask('');
    } finally {
      setAddingTask(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight">{t(lang, 'overviewTitle')}</h1>
          <p className="text-[13px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            {t(lang, 'overviewDesc')}
          </p>
        </div>
        {radar.accountEmail && (
          <span
            className="text-[11.5px] px-2.5 py-1 rounded-full tabular-nums"
            style={{
              backgroundColor: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            {radar.accountEmail}
          </span>
        )}
      </div>

      {/* Top 4 Bento KPI Gauges */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* Antigravity Quotas */}
        <div className="bento-card p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              {t(lang, 'kpiAntigravity')}
            </span>
            <Terminal size={14} style={{ color: 'var(--accent-primary)' }} />
          </div>
          {radar.antigravity.available ? (
            <div className="space-y-2.5">
              {[
                { label: 'Gemini 5h', bucket: gemini5h, color: 'var(--accent-emerald)' },
                { label: 'Gemini Weekly', bucket: geminiWeekly, color: 'var(--accent-primary)' },
                { label: '3P 5h', bucket: p3FiveH, color: 'var(--text-secondary)' },
              ].map(
                (row) =>
                  row.bucket && (
                    <div key={row.label}>
                      <div className="flex items-center justify-between text-[11.5px] mb-1">
                        <span style={{ color: 'var(--text-secondary)' }}>{row.label}</span>
                        <span className="tabular-nums font-medium">
                          {row.bucket.remainingPercent}%{' '}
                          <span style={{ color: 'var(--text-muted)' }}>
                            · {formatCountdown(row.bucket.resetTime)}
                          </span>
                        </span>
                      </div>
                      <div
                        className="h-1.5 rounded-full overflow-hidden"
                        style={{ backgroundColor: 'var(--bg-input)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${row.bucket.remainingPercent}%`,
                            backgroundColor: row.color,
                          }}
                        />
                      </div>
                    </div>
                  )
              )}
            </div>
          ) : (
            <div className="text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {radar.antigravity.errorMessage || 'agy CLI not detected.'}
            </div>
          )}
        </div>

        {/* 5TB Drive Storage */}
        <div className="bento-card p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              {t(lang, 'kpiDrive')}
            </span>
            <HardDrive size={14} style={{ color: 'var(--accent-primary)' }} />
          </div>
          {quota ? (
            <>
              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[22px] font-semibold tracking-tight tabular-nums">
                    {formatBytes(quota.usageBytes)}
                  </span>
                  <span className="text-[12px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    / {formatBytes(quota.limitBytes)}
                  </span>
                </div>
                <div
                  className="h-2 rounded-full overflow-hidden flex mt-2.5"
                  style={{ backgroundColor: 'var(--bg-input)' }}
                >
                  <div style={{ width: `${drivePct}%`, backgroundColor: 'var(--accent-primary)' }} />
                  <div style={{ width: `${photosPct}%`, backgroundColor: 'var(--accent-emerald)' }} />
                  <div style={{ width: `${gmailPct}%`, backgroundColor: 'var(--accent-amber)' }} />
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                <span>Drive {formatBytes(quota.usageInDriveBytes)}</span>
                <span>Photos {formatBytes(quota.usageInPhotosBytes)}</span>
                <span>Mail {formatBytes(quota.usageInGmailBytes)}</span>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={onGoSetup}
              className="text-left text-[12px] underline cursor-pointer"
              style={{ color: 'var(--accent-primary)' }}
            >
              Connect Google Drive in Setup
            </button>
          )}
        </div>

        {/* Google Flow Daily 50 Credits */}
        <div className="bento-card p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              {t(lang, 'kpiFlow')}
            </span>
            <Sparkles size={14} style={{ color: 'var(--accent-amber)' }} />
          </div>
          <div>
            <div className="flex items-baseline justify-between">
              <span className="text-[22px] font-semibold tracking-tight tabular-nums">
                {radar.flow.checkedInToday ? '0' : '50'}{' '}
                <span className="text-[12px] font-normal" style={{ color: 'var(--text-muted)' }}>
                  / {radar.flow.dailyCreditsQuota} cr
                </span>
              </span>
              <span
                className="text-[11px] px-2 py-0.5 rounded-full tabular-nums font-medium"
                style={{
                  backgroundColor: 'var(--accent-amber-soft)',
                  color: 'var(--accent-amber)',
                }}
              >
                {radar.flow.streakDays}d {t(lang, 'streakLabel')}
              </span>
            </div>
            <p className="text-[11.5px] mt-1" style={{ color: 'var(--text-muted)' }}>
              {radar.flow.checkedInToday ? t(lang, 'creditsClaimed') : t(lang, 'creditsReady')}
              {' · '}
              {radar.flow.counts.prompts} packs
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={radar.flow.checkedInToday}
              onClick={onCheckinFlow}
              className="flex-1 h-7 rounded-lg text-[11.5px] font-medium cursor-pointer disabled:opacity-45"
              style={{
                backgroundColor: radar.flow.checkedInToday ? 'var(--bg-input)' : 'var(--accent-primary)',
                color: radar.flow.checkedInToday ? 'var(--text-muted)' : '#fff',
              }}
            >
              {radar.flow.checkedInToday ? t(lang, 'creditsClaimed') : t(lang, 'claimBtn')}
            </button>
            <button
              type="button"
              onClick={() => openExternal(radar.flow.chromeUrl)}
              className="h-7 px-2.5 rounded-lg text-[11.5px] font-medium flex items-center gap-1 cursor-pointer"
              style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <ExternalLink size={11} />
              Flow
            </button>
            <button
              type="button"
              onClick={async () => {
                const p = await openLocalFolder(radar.flow.hotfolderPath);
                onNotify(`${t(lang, 'openHotfolder')}: ${p}`);
              }}
              title={t(lang, 'openHotfolder')}
              className="h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer"
              style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              <FolderOpen size={12} />
            </button>
          </div>
        </div>

        {/* Service Health */}
        <div className="bento-card p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              {t(lang, 'kpiHealth')}
            </span>
            <Activity size={14} style={{ color: 'var(--accent-emerald)' }} />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-[22px] font-semibold tracking-tight tabular-nums">
              {healthyCount}
            </span>
            <span className="text-[12px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
              / {radar.services.length} online
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-2 gap-y-1">
            {radar.services.slice(0, 6).map((svc) => (
              <div key={svc.id} className="flex items-center gap-1.5 text-[11px] truncate">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: statusDotColor(svc.status) }}
                />
                <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                  {svc.name.replace(' (Draft-Only)', '').replace(' (5TB)', '').replace(' Cloud Agent', '')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Lower 2x2 Operational Bento */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {/* Today's Schedule */}
        <section className="bento-card p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[13.5px] font-semibold flex items-center gap-2">
              <Calendar size={14} style={{ color: 'var(--accent-primary)' }} />
              {t(lang, 'todaySchedule')}
            </h2>
            <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {radar.todayEvents.length}
            </span>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {radar.todayEvents.slice(0, 4).map((evt) => (
              <div key={evt.id} className="py-2.5 flex items-start gap-3">
                <span
                  className="text-[11.5px] tabular-nums w-12 shrink-0 pt-0.5 font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {new Date(evt.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium truncate">{evt.summary}</div>
                  {evt.location && (
                    <div className="text-[11.5px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {evt.location}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Priority Inbox (Draft-Only) */}
        <section className="bento-card p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[13.5px] font-semibold flex items-center gap-2">
              <Mail size={14} style={{ color: 'var(--accent-primary)' }} />
              {t(lang, 'priorityInbox')}
            </h2>
            <span
              className="text-[10.5px] px-2 py-0.5 rounded-full font-medium"
              style={{
                backgroundColor: 'var(--accent-emerald-soft)',
                color: 'var(--accent-emerald)',
              }}
            >
              {t(lang, 'draftOnlyBadge')}
            </span>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {radar.priorityEmails.slice(0, 4).map((mail) => (
              <button
                key={mail.id}
                type="button"
                onClick={() => onOpenEmail(mail.id)}
                className="w-full py-2.5 text-left flex items-start gap-2.5 cursor-pointer hover:opacity-85 transition-opacity"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full mt-2 shrink-0"
                  style={{
                    backgroundColor: mail.unread ? 'var(--accent-primary)' : 'transparent',
                  }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[13px] truncate ${mail.unread ? 'font-semibold' : 'font-medium'}`}>
                      {mail.subject}
                    </span>
                  </div>
                  <div className="text-[11.5px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {mail.from}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Tasks */}
        <section className="bento-card p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[13.5px] font-semibold">{t(lang, 'openTasks')}</h2>
            <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {radar.openTasks.length}
            </span>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newTask}
              onChange={(e) => setNewTask(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddTask()}
              placeholder={t(lang, 'addTaskPlaceholder')}
              className="surface-input flex-1 h-8 px-3 text-[12.5px]"
            />
            <button
              type="button"
              disabled={addingTask || !newTask.trim()}
              onClick={handleAddTask}
              className="h-8 px-2.5 rounded-lg flex items-center gap-1 text-[12px] font-medium cursor-pointer disabled:opacity-45"
              style={{ backgroundColor: 'var(--accent-primary)', color: '#fff' }}
            >
              <Plus size={13} />
            </button>
          </div>
          <div className="space-y-1.5">
            {radar.openTasks.slice(0, 5).map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={() => onToggleTask(task.id, !task.completed, task.taskListId)}
                className="w-full flex items-start gap-2.5 px-2 py-1.5 rounded-lg text-left cursor-pointer"
                style={{ backgroundColor: 'var(--bg-card-elevated)' }}
              >
                <span
                  className="w-4 h-4 mt-0.5 rounded-[5px] flex items-center justify-center shrink-0"
                  style={{
                    border: '1px solid var(--border-strong)',
                    backgroundColor: task.completed ? 'var(--accent-emerald)' : 'transparent',
                  }}
                >
                  {task.completed && <Check size={11} color="#fff" />}
                </span>
                <span className="text-[12.5px] leading-snug">{task.title}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Active Jules PRs */}
        <section className="bento-card p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[13.5px] font-semibold flex items-center gap-2">
              <GitPullRequest size={14} style={{ color: 'var(--accent-emerald)' }} />
              {t(lang, 'julesTitle')}
            </h2>
            <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {radar.julesSessions.length}
            </span>
          </div>
          <div className="space-y-2">
            {radar.julesSessions.slice(0, 4).map((session) => (
              <div
                key={session.id}
                className="p-3 rounded-lg flex flex-col gap-1.5"
                style={{
                  backgroundColor: 'var(--bg-card-elevated)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-medium truncate">{session.title}</span>
                  <span
                    className="text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0"
                    style={{
                      backgroundColor:
                        session.state === 'COMPLETED'
                          ? 'var(--accent-emerald-soft)'
                          : session.state === 'AWAITING_USER_FEEDBACK'
                            ? 'var(--accent-amber-soft)'
                            : 'var(--accent-soft)',
                      color:
                        session.state === 'COMPLETED'
                          ? 'var(--accent-emerald)'
                          : session.state === 'AWAITING_USER_FEEDBACK'
                            ? 'var(--accent-amber)'
                            : 'var(--accent-primary)',
                    }}
                  >
                    {session.state}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <span className="truncate">{session.source.replace('sources/github/', '')}</span>
                  {session.prUrl && (
                    <button
                      type="button"
                      onClick={() => openExternal(session.prUrl!)}
                      className="flex items-center gap-1 cursor-pointer shrink-0"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      PR #{session.prNumber ?? 'link'}
                      <ExternalLink size={10} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
