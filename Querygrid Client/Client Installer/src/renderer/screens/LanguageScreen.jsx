import React from 'react';
import WizardLayout from '../components/WizardLayout';
import LanguageDropdown from '../components/LanguageDropdown';
import { useI18n } from '../i18n';

// Home screen: choose the interface language used by the installer and saved for the QueryGrid Client.
export default function LanguageScreen({ steps, onCancel, language, onLanguageChange, onPrevious, onNext }) {
  const { t } = useI18n();

  return (
    <WizardLayout
      steps={steps}
      activeStep="language"
      title={t('language.title')}
      onCancel={onCancel}
      footerActions={(
        <>
          <button type="button" className="btn btn-secondary" onClick={onPrevious}>{t('common.back')}</button>
          <button type="button" className="btn btn-primary" onClick={onNext}>{t('common.continue')}</button>
        </>
      )}
    >
      <section className="setup-section">
        <p className="welcome-instruction important">{t('language.heading')}</p>
        <div className="form-field">
          <label className="field-label">{t('language.prompt')}</label>
          <LanguageDropdown value={language} onChange={onLanguageChange} />
        </div>
        <p className="setup-note">{t('language.note')}</p>
      </section>
    </WizardLayout>
  );
}
