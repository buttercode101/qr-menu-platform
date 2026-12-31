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
    <div className="fixed bottom-5 left-1/2 sm:left-auto sm:right-5 z-[120] flex w-[calc(100%-2rem)] sm:w-auto flex-col gap-2 -translate-x-1/2 sm:translate-x-0 pointer-events-none">
      {toasts.map(toast => (
        <div
          key={toast.id}
          className="glass-dark pointer-events-auto flex items-start gap-3 rounded-2xl px-4 py-3 pr-3 min-w-0 sm:min-w-[300px] max-w-[420px] animate-pop-in"
          role="status"
        >
          <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${COLORS[toast.type]}`}>
            {ICONS[toast.type]}
          </span>
          <div className="flex-1 text-sm leading-snug text-white/95">{toast.message}</div>
          <button
            onClick={() => setToasts(prev => prev.filter(t => t.id !== toast.id))}
            className="shrink-0 rounded-full p-1 text-white/50 hover:text-white hover:bg-white/10 transition"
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
