import React from 'react';
import WizardLayout from '../components/WizardLayout';
import { useI18n } from '../i18n';

// Upgrade and uninstall are reached from detection when the client is installed; both are planned for a later release.
export default function ManageScreen({ steps, onCancel, action, onPrevious }) {
  const { t } = useI18n();

  return (
    <WizardLayout
      steps={steps}
      activeStep="manage"
      title={t(`manage.${action}Title`)}
      onCancel={onCancel}
      footerActions={(
        <button type="button" className="btn btn-secondary" onClick={onPrevious}>{t('common.back')}</button>
      )}
    >
      <section className="setup-section">
        <div className="setup-summary">
          <h3>{t(`manage.${action}Title`)}</h3>
          <p>{t(`manage.${action}Text`)}</p>
        </div>
      </section>
    </WizardLayout>
  );
}
