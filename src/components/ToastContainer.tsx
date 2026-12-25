import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { ToastItem } from '../hooks/useToast.ts';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => {
        const icon =
          toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
          ) : toast.tone === 'error' ? (
            <XCircle className="h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-[#4F46E5] dark:text-[#818CF8]" aria-hidden="true" />
          );

        return (
          <div
            key={toast.id}
            role="status"
            className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 shadow-lg transition-opacity dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <span className="mt-0.5">{icon}</span>
            <p className="flex-1 leading-snug">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
