import React from 'react';
import Sidebar from './Sidebar';
import { useI18n } from '../i18n';

// Shared sidebar + header/body/footer frame used by every wizard step. Cancel and the native window close share
// the same confirmation dialog, which App owns.
export default function WizardLayout({ steps, activeStep, title, children, footerStart, footerActions, onCancel, cancelDisabled = false, bodyClassName = '' }) {
  const { t } = useI18n();

  return (
    <div className="wizard-container">
      <Sidebar steps={steps} activeStep={activeStep} />
      <main className="content">
        {title && (
          <div className="content-header">
            <h2>{title}</h2>
          </div>
        )}
        <div className={`content-body ${bodyClassName}`.trim()}>{children}</div>
        <div className="content-footer">
          <div className="button-group">
            {onCancel && (
              <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={cancelDisabled}>{t('common.cancel')}</button>
            )}
            {footerStart}
          </div>
          <div className="button-group">{footerActions}</div>
        </div>
      </main>
    </div>
  );
}
