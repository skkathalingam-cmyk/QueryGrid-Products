import React, { useState } from 'react';
import WizardLayout from '../components/WizardLayout';

export default function WelcomeAndLicenseScreen({ onNext }) {
  const [agreedToTerms, setAgreedToTerms] = useState(null);

  return (
    <WizardLayout
      title="License Agreement"
      footerActions={(
        <button className="btn btn-primary" onClick={onNext} disabled={agreedToTerms !== true}>Next</button>
      )}
    >
      <div className="license-section">
        <p className="welcome-instruction important">Welcome to the QueryGrid Client Installer. QueryGrid Client version 27.1 and its required components will be installed.</p>
        <p className="welcome-instruction">Please read and accept the License Agreement to continue.</p>

        <div className="license-box">
          <div className="license-box-header">
            <h3>QueryGrid Client</h3>
            <p>License Agreement</p>
          </div>
          <div className="license-box-content">
            {/* TODO: replace with the final QueryGrid Client licence text. */}
            <p><strong>Welcome!</strong></p>
            <p>These Terms and Conditions govern your use of the QueryGrid Client and related services. By downloading, installing, or using the Application, you agree to be bound by these Terms.</p>
          </div>
        </div>
      </div>
      <div className="license-options">
        <label className="radio-option">
          <input type="radio" name="license" checked={agreedToTerms === true} onChange={() => setAgreedToTerms(true)} />
          <span>I accept the terms of the license agreement.</span>
        </label>
        <label className="radio-option">
          <input type="radio" name="license" checked={agreedToTerms === false} onChange={() => setAgreedToTerms(false)} />
          <span>I disagree the terms of the license agreement.</span>
        </label>
      </div>
    </WizardLayout>
  );
}
