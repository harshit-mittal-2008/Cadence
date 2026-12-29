import { CheckCircle2, AlertCircle, RotateCcw, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  text: string;
  kind: 'info' | 'success' | 'error';
  onUndo?: () => void;
}

interface ToastBarProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function ToastBar({ toast, onDismiss }: ToastBarProps) {
  if (!toast) return null;

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 animate-fade-up px-4 max-w-[92vw]">
      <div className="flex items-center gap-3 rounded-xl px-4 py-2.5 shadow-lg border border-[var(--border-strong)] bg-[#111827] dark:bg-[#F1F5F9] text-white dark:text-[#0D1114] text-sm">
        {toast.kind === 'error' ? (
          <AlertCircle className="w-4 h-4 text-rose-400 dark:text-rose-600 shrink-0" />
        ) : (
          <CheckCircle2 className="w-4 h-4 text-teal-400 dark:text-teal-700 shrink-0" />
        )}
        <span className="truncate">{toast.text}</span>
        {toast.onUndo && (
          <button
            type="button"
            onClick={() => {
              toast.onUndo?.();
              onDismiss();
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold bg-white/15 dark:bg-black/10 hover:bg-white/25 dark:hover:bg-black/20 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            Undo
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="p-0.5 rounded hover:bg-white/15 dark:hover:bg-black/10 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
