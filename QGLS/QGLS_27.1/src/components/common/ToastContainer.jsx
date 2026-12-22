import { useEffect } from 'react';

export default function ToastContainer({ toasts, dismiss }) {
  useEffect(() => {
    const timers = toasts.map((toast) => window.setTimeout(() => dismiss(toast.id), 4500));
    return () => timers.forEach(window.clearTimeout);
  }, [toasts, dismiss]);
  return (
    <div className="toast-container" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast ${toast.type === 'error' ? 'toast-error' : ''}`} role="status">
          <div><div className="toast-title">{toast.title}</div>{toast.message && <div className="muted">{toast.message}</div>}</div>
          <button className="icon-button" type="button" aria-label="Dismiss notification" onClick={() => dismiss(toast.id)}>×</button>
        </div>
      ))}
    </div>
  );
}
