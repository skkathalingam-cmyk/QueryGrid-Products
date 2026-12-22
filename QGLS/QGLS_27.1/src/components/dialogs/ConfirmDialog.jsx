import { useEffect } from 'react';

export default function ConfirmDialog({ title, message, detail, confirmLabel = 'Confirm', destructive = false, busy = false, onCancel, onConfirm }) {
  useEffect(() => {
    function keydown(event) {
      if (event.key === 'Escape' && !busy) onCancel();
    }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [busy, onCancel]);
  return (
    <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel(); }}>
      <section className="dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
        <header className="dialog-header"><h2 id="confirm-title">{title}</h2><button className="icon-button" type="button" onClick={onCancel} aria-label="Close confirmation" disabled={busy}>×</button></header>
        <div className="dialog-body">
          <p>{message}</p>
          {detail && <div className={destructive ? 'alert alert-warning' : 'alert alert-info'} role="alert">{detail}</div>}
          <div className="dialog-footer">
            <button className="btn btn-secondary" type="button" onClick={onCancel} disabled={busy}>Cancel</button>
            <button className={`btn ${destructive ? 'btn-danger' : 'btn-primary'}`} type="button" onClick={onConfirm} disabled={busy}>{busy ? 'Working…' : confirmLabel}</button>
          </div>
        </div>
      </section>
    </div>
  );
}
