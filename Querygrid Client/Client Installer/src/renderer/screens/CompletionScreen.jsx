import React from 'react';
import WizardLayout from '../components/WizardLayout';
import { useI18n } from '../i18n';

export default function CompletionScreen({ steps, result, onClose }) {
  const { t } = useI18n();
  const componentNames = [
    t('components.configurator'),
    ...(result.components.pluginExtender ? [t('components.pluginExtender')] : []),
    ...(result.components.languagePacks ? [t('components.languagePacks')] : []),
  ];

  return (
    <WizardLayout
      steps={steps}
      activeStep="finish"
      title={t('finish.title')}
      footerActions={(
        <>
          <button type="button" className="btn btn-secondary" onClick={() => window.electronAPI.openInstallFolder()}>{t('finish.openFolder')}</button>
          <button type="button" className="btn btn-primary" onClick={onClose}>{t('finish.close')}</button>
        </>
      )}
    >
      <section className="setup-section">
        <p className="completion-status">
          <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><circle cx="8" cy="8" r="7" className="log-icon-success-bg" /><path d="M4.8 8.3l2.2 2.2 4.2-4.6" className="log-icon-mark" /></svg>
          {t('finish.heading')}
        </p>
        <p className="setup-intro">{t('finish.text')}</p>
        <dl className="detail-list completion-summary">
          <dt>{t('finish.location')}</dt>
          <dd><span className="detail-path">{result.clientRoot}</span></dd>
          <dt>{t('finish.docbases')}</dt>
          <dd>{result.docbases.join(', ')}</dd>
          <dt>{t('finish.components')}</dt>
          <dd>{componentNames.join(', ')}</dd>
        </dl>
      </section>
    </WizardLayout>
  );
}
