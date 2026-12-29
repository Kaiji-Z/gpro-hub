import { ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { GmailDetail } from '../lib/api';
import type { Lang } from '../lib/i18n';

interface EmailDrawerProps {
  message: GmailDetail | null;
  lang: Lang;
  onClose: () => void;
  onSaveDraft: (payload: { to: string; subject: string; body: string; threadId?: string }) => Promise<void>;
}

export function EmailDrawer({ message, lang, onClose, onSaveDraft }: EmailDrawerProps) {
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setBody('');
  }, [message?.id]);

  if (!message) return null;

  const extractEmail = (from: string) => {
    const match = from.match(/<([^>]+)>/);
    return match ? match[1] : from;
  };

  const handleSubmit = async () => {
    if (!body.trim()) return;
    setSaving(true);
    try {
      await onSaveDraft({
        to: extractEmail(message.from),
        subject: message.subject.startsWith('Re:') ? message.subject : `Re: ${message.subject}`,
        body: body.trim(),
        threadId: message.threadId,
      });
      setBody('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/45 backdrop-blur-[1px]" onClick={onClose} />
      <div
        className="relative w-full max-w-xl h-full flex flex-col hairline-l shadow-2xl"
        style={{ backgroundColor: 'var(--bg-card)' }}
      >
        <div className="flex items-start justify-between gap-3 p-5 hairline-b">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold leading-snug">{message.subject}</h2>
            <p className="text-[12px] mt-1 truncate" style={{ color: 'var(--text-secondary)' }}>
              {message.from}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg cursor-pointer shrink-0"
            style={{ color: 'var(--text-muted)', border: '1px solid var(--border-subtle)' }}
          >
            <X size={15} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <pre
            className="whitespace-pre-wrap text-[13px] leading-relaxed font-sans m-0"
            style={{ color: 'var(--text-secondary)' }}
          >
            {message.bodyText}
          </pre>
        </div>

        <div className="p-5 hairline-t" style={{ backgroundColor: 'var(--bg-card-elevated)' }}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-medium">
              {lang === 'zh' ? '草稿回复' : 'Draft Reply'}
            </span>
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium"
              style={{
                backgroundColor: 'var(--accent-emerald-soft)',
                color: 'var(--accent-emerald)',
              }}
            >
              <ShieldCheck size={11} />
              {lang === 'zh' ? '仅保存为草稿，不会自动发送' : 'Draft-only · never auto-sends'}
            </span>
          </div>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={4}
            placeholder={
              lang === 'zh'
                ? '输入回复内容，将安全保存到 Gmail 草稿箱...'
                : 'Write your reply — saved safely to Gmail Drafts...'
            }
            className="surface-input w-full p-3 text-[13px] resize-none"
          />
          <div className="flex justify-end mt-3">
            <button
              type="button"
              disabled={saving || !body.trim()}
              onClick={handleSubmit}
              className="px-4 py-2 rounded-lg text-[12.5px] font-medium cursor-pointer disabled:opacity-45"
              style={{ backgroundColor: 'var(--accent-primary)', color: '#fff' }}
            >
              {saving
                ? lang === 'zh'
                  ? '保存中...'
                  : 'Saving...'
                : lang === 'zh'
                  ? '保存到 Gmail 草稿箱'
                  : 'Save to Gmail Drafts'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
