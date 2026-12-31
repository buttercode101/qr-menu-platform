export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
  duration?: number;
}

const TOAST_EVENT = 'qr-menu-toast';

let toastCounter = 0;

export function showToast(message: string, type: ToastType = 'success', duration = 3500) {
  const id = `${Date.now()}-${toastCounter++}`;
  const toast: Toast = { id, message, type, duration };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: toast }));
  }
  return id;
}

export function hideToast(id: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('qr-menu-toast-hide', { detail: { id } }));
  }
}

export function showSuccess(message: string, duration?: number) {
  return showToast(message, 'success', duration);
}

export function showError(message: string, duration?: number) {
  return showToast(message, 'error', duration);
}

export function showInfo(message: string, duration?: number) {
  return showToast(message, 'info', duration);
}

export function showWarning(message: string, duration?: number) {
  return showToast(message, 'warning', duration);
}