import React, { useEffect, useRef } from 'react';
import { useI18n } from '../i18n';

// variant: 'exit' (confirm abort), 'busy' (installation running, cannot close), 'finished' (installed, confirm close).
export default function CancelConfirmDialog({ variant = 'exit', onConfirm, onDismiss }) {
  const { t } = useI18n();
  const dismissRef = useRef(null);

  useEffect(() => {
    dismissRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onDismiss]);

  const title = t(`dialog.${variant}Title`);
  const text = t(`dialog.${variant}Text`);

  return (
    <div className="modal-overlay">
      <div className="modal-dialog" role="alertdialog" aria-modal="true" aria-labelledby="cancel-confirm-title" aria-describedby="cancel-confirm-text">
        <h3 id="cancel-confirm-title">{title}</h3>
        <p id="cancel-confirm-text">{text}</p>
        <div className="modal-actions">
          {variant === 'busy' ? (
            <button ref={dismissRef} type="button" className="btn btn-primary" onClick={onDismiss}>{t('common.ok')}</button>
          ) : (
            <>
              <button ref={dismissRef} type="button" className="btn btn-secondary" onClick={onDismiss}>{t('common.no')}</button>
              <button type="button" className="btn btn-primary" onClick={onConfirm}>{t('common.yes')}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
