import { CheckCircle2, Info } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'ok' | 'info' | 'error';
}

export function Toast({ toast }: { toast: ToastMessage | null }) {
  if (!toast) return null;
  const isError = toast.tone === 'error';
  return (
    <div className="fixed bottom-5 right-5 z-50 pointer-events-none">
      <div
        className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-[12.5px] font-medium shadow-lg"
        style={{
          backgroundColor: 'var(--bg-card-elevated)',
          border: `1px solid ${isError ? 'var(--accent-rose)' : 'var(--border-strong)'}`,
          color: isError ? 'var(--accent-rose)' : 'var(--text-primary)',
        }}
      >
        {isError ? (
          <Info size={14} />
        ) : (
          <CheckCircle2 size={14} style={{ color: 'var(--accent-emerald)' }} />
        )}
        <span>{toast.text}</span>
      </div>
    </div>
  );
}
