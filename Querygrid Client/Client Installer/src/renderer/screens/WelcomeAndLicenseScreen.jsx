import React, { useState } from 'react';
import WizardLayout from '../components/WizardLayout';
import { useI18n } from '../i18n';
import { CLIENT_PRODUCT_VERSION } from '../productVersion';

export default function WelcomeAndLicenseScreen({ steps, onCancel, onNext }) {
  const { t } = useI18n();
  const [agreedToTerms, setAgreedToTerms] = useState(null);

  return (
    <WizardLayout
      steps={steps}
      activeStep="welcome"
      title={t('welcome.title')}
      onCancel={onCancel}
      footerActions={(
        <button type="button" className="btn btn-primary" onClick={onNext} disabled={agreedToTerms !== true}>{t('common.next')}</button>
      )}
    >
      <div className="license-section">
        <p className="welcome-instruction important">{t('welcome.intro', { version: CLIENT_PRODUCT_VERSION })}</p>
        <p className="welcome-instruction">{t('welcome.instruction')}</p>

        <div className="license-box">
          <div className="license-box-header">
            <h3>{t('welcome.licenseProduct')}</h3>
            <p>{t('welcome.licenseTitle')}</p>
          </div>
          <div className="license-box-content">
            {/* TODO: replace with the final QueryGrid Client licence text. */}
            <p><strong>{t('welcome.licenseWelcome')}</strong></p>
            <p>{t('welcome.licenseBody')}</p>
          </div>
        </div>

        <div className="license-options">
          <label className="radio-option">
            <input type="radio" name="license" value="accept" checked={agreedToTerms === true} onChange={() => setAgreedToTerms(true)} />
            <span>{t('welcome.accept')}</span>
          </label>
          <label className="radio-option">
            <input type="radio" name="license" value="decline" checked={agreedToTerms === false} onChange={() => setAgreedToTerms(false)} />
            <span>{t('welcome.decline')}</span>
          </label>
        </div>
      </div>
    </WizardLayout>
  );
}
