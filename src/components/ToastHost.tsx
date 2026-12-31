'use client';

import { useEffect, useState } from 'react';
import { Toast } from '@/lib/toast';

const ICONS = {
  success: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  ),
  error: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
    </svg>
  ),
  info: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  warning: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
    </svg>
  ),
};

const COLORS: Record<string, string> = {
  success: 'bg-lime text-ink',
  error: 'bg-coral text-white',
  info: 'bg-violet text-white',
  warning: 'bg-amber-300 text-ink',
};

export default function ToastHost() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    function handleToast(e: CustomEvent<Toast>) {
      const toast = e.detail;
      setToasts(prev => [...prev.slice(-2), toast]);
      if (toast.duration && toast.duration > 0) {
        setTimeout(() => {
          setToasts(prev => prev.filter(t => t.id !== toast.id));
        }, toast.duration);
      }
    }

    function handleHide(e: CustomEvent<{ id: string }>) {
      setToasts(prev => prev.filter(t => t.id !== e.detail.id));
    }

    window.addEventListener('qr-menu-toast', handleToast as EventListener);
    window.addEventListener('qr-menu-toast-hide', handleHide as EventListener);
    return () => {
      window.removeEventListener('qr-menu-toast', handleToast as EventListener);
      window.removeEventListener('qr-menu-toast-hide', handleHide as EventListener);
    };
  }, []);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed left-1/2 top-[calc(4.5rem+env(safe-area-inset-top))] z-[120] flex w-[calc(100%-1.5rem)] max-w-[420px] -translate-x-1/2 flex-col gap-2 sm:bottom-5 sm:left-auto sm:right-5 sm:top-auto sm:w-auto sm:max-w-none sm:translate-x-0 sm:items-end"
    >
      {toasts.map(toast => (
        <div
          key={toast.id}
          className="glass-dark pointer-events-auto flex w-full min-w-0 animate-pop-in items-start gap-2.5 rounded-2xl px-3.5 py-3 sm:w-auto sm:min-w-[300px] sm:max-w-[420px]"
          role="status"
        >
          <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${COLORS[toast.type] || COLORS.info}`}>
            {ICONS[toast.type] || ICONS.info}
          </span>
          <div className="flex-1 text-sm leading-snug text-white/95">{toast.message}</div>
          <button
            onClick={() => setToasts(prev => prev.filter(t => t.id !== toast.id))}
            className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white"
            aria-label="Dismiss notification"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      ))}
    </div>
  );
}
