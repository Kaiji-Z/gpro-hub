import { CheckCircle2, Copy, ExternalLink, Film, FolderOpen } from 'lucide-react';
import { useState } from 'react';
import type { ApiClient, FlowStatus } from '../lib/api';
import { openExternal, openLocalFolder } from '../lib/bridge';
import { t, type Lang } from '../lib/i18n';

interface FlowStudioViewProps {
  api: ApiClient;
  flow: FlowStatus;
  lang: Lang;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'ok' | 'info' | 'error') => void;
}

export function FlowStudioView({ api, flow, lang, onRefresh, onNotify }: FlowStudioViewProps) {
  const [title, setTitle] = useState(lang === 'zh' ? '产品开场宣传镜头' : 'Launch Trailer Opening');
  const [ratio, setRatio] = useState('16:9');
  const [scenePrompt, setScenePrompt] = useState(
    lang === 'zh'
      ? '阳光洒在浅色木质书桌上，打开的 MacBook 显示简洁浅色工作台界面，轻柔缓慢推移镜头，电影级自然光。'
      : 'Sunlight across a pale oak desk, open MacBook showing a clean sunlit workbench, gentle slow dolly push-in, natural cinema light.'
  );
  const [style, setStyle] = useState(
    lang === 'zh' ? '35mm 自然光电影感，干净画面纹理' : '35mm natural daylight cinema, clean film grain'
  );
  const [busy, setBusy] = useState(false);

  const handleCheckin = async () => {
    setBusy(true);
    try {
      await api.checkinFlow(lang === 'zh' ? '在 Flow 工坊完成今日打卡' : 'Daily check-in from Flow Studio');
      await onRefresh();
      onNotify(lang === 'zh' ? '已记录今日已领 50 点' : 'Marked today claimed (50 cr)');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePack = async () => {
    if (!title.trim() || !scenePrompt.trim()) return;
    setBusy(true);
    try {
      const res = await api.flowDailyBridge({
        title: title.trim(),
        scenePrompt: scenePrompt.trim(),
        style: style.trim(),
        aspectRatio: ratio,
        checkin: false,
      });
      await onRefresh();
      onNotify(
        lang === 'zh'
          ? `提示词包已保存：${res.pack.title}`
          : `Saved prompt pack: ${res.pack.title}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">{t(lang, 'flowTitle')}</h1>
        <p className="text-[14px] mt-1" style={{ color: 'var(--ink-secondary)' }}>
          {t(lang, 'flowSubtitle')}
        </p>
      </div>

      {/* Prominent Daily 50-Credit Punch Card */}
      <section className="surface-panel p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <div
            className="w-12 h-12 rounded-[13px] flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--svc-flow-tint)', color: 'var(--svc-flow-ink)' }}
          >
            <Film size={22} aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[22px] font-semibold tabular-nums">
                {flow.checkedInToday
                  ? lang === 'zh' ? '今日已领取' : 'Claimed today'
                  : lang === 'zh' ? '50 / 50 点待领' : '50 / 50 credits ready'}
              </span>
              <span
                className="text-[12px] font-medium px-2.5 py-0.5 rounded-full tabular-nums"
                style={{ backgroundColor: 'var(--svc-flow-tint)', color: 'var(--svc-flow-ink)' }}
              >
                {lang === 'zh' ? `连续打卡 ${flow.streakDays} 天` : `${flow.streakDays}-day streak`}
              </span>
            </div>
            <p className="text-[13px] mt-1 tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
              {lang === 'zh'
                ? `本地素材库已有 ${flow.counts.prompts} 份提示词包、${flow.counts.references} 张参考图、${flow.counts.outputs} 段成片。`
                : `${flow.counts.prompts} prompt packs, ${flow.counts.references} references, ${flow.counts.outputs} rendered clips stored locally.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={busy || flow.checkedInToday}
            onClick={() => void handleCheckin()}
            className="btn-primary"
          >
            <CheckCircle2 size={15} aria-hidden="true" />
            {flow.checkedInToday ? t(lang, 'claimedTodayBtn') : t(lang, 'claimCreditsBtn')}
          </button>
          <button
            type="button"
            onClick={() => void openExternal(flow.chromeUrl)}
            className="btn-secondary"
          >
            <ExternalLink size={14} aria-hidden="true" />
            {t(lang, 'openFlowChrome')}
          </button>
          <button
            type="button"
            onClick={async () => {
              const p = await openLocalFolder(flow.hotfolderPath);
              onNotify(`${t(lang, 'openHotfolderBtn')}: ${p}`);
            }}
            className="btn-quiet"
          >
            <FolderOpen size={15} aria-hidden="true" />
            {t(lang, 'openHotfolderBtn')}
          </button>
        </div>
      </section>

      {/* Prompt Pack Builder + Recent Packs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 surface-panel p-5 sm:p-6 space-y-4">
          <h2 className="text-[16px] font-semibold">
            {lang === 'zh' ? '准备今天的提示词包' : 'Build a prompt pack'}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="flow-title" className="block text-[12px] font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'zh' ? '作品标题' : 'Pack title'}
              </label>
              <input
                id="flow-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="field-input w-full h-10 px-3"
              />
            </div>
            <div>
              <label htmlFor="flow-ratio" className="block text-[12px] font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'zh' ? '视频画幅' : 'Aspect ratio'}
              </label>
              <select
                id="flow-ratio"
                value={ratio}
                onChange={(e) => setRatio(e.target.value)}
                className="field-input w-full h-10 px-3"
              >
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
                <option value="1:1">1:1</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="flow-scene" className="block text-[12px] font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
              {lang === 'zh' ? '画面描述' : 'Scene prompt'}
            </label>
            <textarea
              id="flow-scene"
              rows={4}
              value={scenePrompt}
              onChange={(e) => setScenePrompt(e.target.value)}
              className="field-input w-full p-3.5 resize-none"
            />
          </div>

          <div>
            <label htmlFor="flow-style" className="block text-[12px] font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
              {lang === 'zh' ? '光线与风格备注' : 'Visual style notes'}
            </label>
            <input
              id="flow-style"
              type="text"
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="field-input w-full h-10 px-3"
            />
          </div>

          <button
            type="button"
            disabled={busy || !title.trim() || !scenePrompt.trim()}
            onClick={() => void handleCreatePack()}
            className="btn-primary"
          >
            {t(lang, 'savePackBtn')}
          </button>
        </section>

        <section className="lg:col-span-5 surface-panel p-5 space-y-3">
          <h2 className="text-[16px] font-semibold">
            {lang === 'zh' ? '最近的提示词包' : 'Recent prompt packs'}
          </h2>
          <div className="divider-list">
            {flow.recentPacks.map((pack) => (
              <div key={pack.id} className="py-3 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[14px] font-semibold">{pack.title}</div>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(pack.scenePrompt);
                      onNotify(t(lang, 'copied'));
                    }}
                    aria-label={t(lang, 'copy')}
                    className="btn-quiet h-7 px-2 text-[12px] shrink-0"
                  >
                    <Copy size={13} aria-hidden="true" />
                    {t(lang, 'copy')}
                  </button>
                </div>
                <p className="text-[13px] line-clamp-2" style={{ color: 'var(--ink-secondary)' }}>
                  {pack.scenePrompt}
                </p>
                <div className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                  {pack.aspectRatio} · {pack.model}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
