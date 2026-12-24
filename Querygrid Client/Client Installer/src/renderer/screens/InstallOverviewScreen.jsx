import React from 'react';
import WizardLayout from '../components/WizardLayout';
import { useI18n } from '../i18n';
import { CLIENT_PRODUCT_VERSION } from '../productVersion';

// Screen 0: what the installer is going to put on this machine.
export default function InstallOverviewScreen({ steps, onCancel, detection, onPrevious, onNext }) {
  const { t } = useI18n();
  const clientRoot = detection.clientRoot;

  return (
    <WizardLayout
      steps={steps}
      activeStep="overview"
      title={t('overview.title')}
      onCancel={onCancel}
      footerActions={(
        <>
          <button type="button" className="btn btn-secondary" onClick={onPrevious}>{t('common.back')}</button>
          <button type="button" className="btn btn-primary" onClick={onNext}>{t('common.next')}</button>
        </>
      )}
    >
      <section className="setup-section">
        <p className="setup-intro">{t('overview.intro')}</p>
        <div className="setup-summary">
          <h3>{t('overview.summaryTitle', { version: CLIENT_PRODUCT_VERSION })}</h3>
          <p>{t('overview.summaryText')}</p>
          <ul className="component-list">
            <li>{t('overview.itemDirectory', { path: clientRoot })}</li>
            <li>{t('overview.itemConfigurator')}</li>
            <li>{t('overview.itemPluginExtender')}</li>
            <li>{t('overview.itemLanguagePacks')}</li>
            <li>{t('overview.itemProperties', { path: `${clientRoot}\\config` })}</li>
          </ul>
        </div>
        <p className="setup-note">{t('overview.note')}</p>
      </section>
    </WizardLayout>
  );
}
