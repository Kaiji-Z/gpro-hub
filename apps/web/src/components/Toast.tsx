import { AlertCircle, CheckCircle2 } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'ok' | 'info' | 'error';
}

export function Toast({ toast }: { toast: ToastMessage | null }) {
  if (!toast) return null;
  const isError = toast.tone === 'error';
  return (
    <div
      className="fixed bottom-5 right-5 z-50 pointer-events-none max-w-[90vw]"
      role="status"
      aria-live="polite"
    >
      <div
        className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-medium"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: `1px solid ${isError ? 'var(--danger-ink)' : 'var(--border-strong)'}`,
          color: isError ? 'var(--danger-ink)' : 'var(--ink-primary)',
          boxShadow: 'var(--shadow-overlay)',
        }}
      >
        {isError ? (
          <AlertCircle size={15} aria-hidden="true" />
        ) : (
          <CheckCircle2 size={15} aria-hidden="true" style={{ color: 'var(--svc-drive-ink)' }} />
        )}
        <span>{toast.text}</span>
      </div>
    </div>
  );
}
