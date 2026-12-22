import React, { useState } from 'react';
import Sidebar from '../components/Sidebar';
import CancelConfirmDialog from '../components/CancelConfirmDialog';

export default function WelcomeAndLicenseScreen({ onNext }) {
  const [agreedToTerms, setAgreedToTerms] = useState(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const handleNextClick = () => {
    if (agreedToTerms) {
      onNext();
    }
  };

  const handleCancel = () => {
    setShowCancelConfirm(true);
  };

  return (
    <div className="welcome-license-container">
      {/* Left Sidebar */}
      <Sidebar />

      {/* Right Content */}
      <div className="content">
        {/* Header */}
        <div className="content-header">
          <h2>License Agreement</h2>
        </div>

        {/* Body */}
        <div className="content-body">
          <div className="license-section">
            <p className="welcome-instruction important">Welcome to the QueryGrid Server Installer. QueryGrid Server version 27.1 and its required components will be installed.</p>
            <p className="welcome-instruction">Please read and accept the License Agreement to continue.</p>
            
            <div className="license-box">
              <div className="license-box-header">
                <h3>QueryGrid Server</h3>
                <p>License Agreement</p>
              </div>
              <div className="license-box-content">
                <p><strong>Welcome!</strong></p>
                <p>These Terms and Conditions govern your use of our QueryGrid Server application and related services. Please read these Terms carefully. By downloading, installing, or using the Application, you agree to be bound by these Terms.</p>
                
                <p><strong>1. Acceptance of Terms</strong></p>
                <p>By accessing or using this application, you agree to comply with these Terms and all applicable laws and regulations. If you are using the app on behalf of an organization, you represent that you have the authority to bind that organization to these Terms.</p>
                
                <p><strong>2. License Grant</strong></p>
                <p>We grant you a limited, non-exclusive, non-transferable license to use the Application in accordance with these Terms. You may not sublicense, sell, rent, lease, transfer, assign, or otherwise dispose of the Application without prior written consent from QueryGrid.</p>
                
                <p><strong>3. Data and Confidentiality</strong></p>
                <p>All data and configurations you provide are treated as confidential. We implement industry-standard security measures to protect your information. We do not share your information with third parties without explicit consent.</p>
                
                <p><strong>4. Restrictions</strong></p>
                <p>You shall not use the Application for any illegal purpose or in violation of any laws or regulations. You shall not attempt to gain unauthorized access to the Application or its systems. You shall not reverse engineer, decompile, or disassemble any part of the Application.</p>
                
                <p><strong>5. Support and Maintenance</strong></p>
                <p>We provide technical support and regular updates to ensure the Application functions correctly. You are responsible for maintaining the security of your system and keeping all software components updated.</p>

                <p><strong>6. Changes to Terms</strong></p>
                <p>QueryGrid reserves the right to modify these Terms and Conditions at any time. Your continued use of the Application following the posting of revised Terms means that you accept and agree to the changes.</p>
              </div>
            </div>
          </div>
           <div className="license-options">
                <label className="radio-option">
                <input
                    type="radio"
                    name="license"
                    checked={agreedToTerms === true}
                    onChange={() => setAgreedToTerms(true)}
                />
                <span>I accept the terms of the license agreement.</span>
                </label>
                <label className="radio-option">
                <input
                    type="radio"
                    name="license"
                    checked={agreedToTerms === false}
                    onChange={() => setAgreedToTerms(false)}
                />
                <span>I disagree the terms of the license agreement.</span>
                </label>
          </div>
        </div>

        {/* Footer */}
        <div className="content-footer">
            <div className="button-group">
                <button className="btn btn-secondary" onClick={handleCancel}>Cancel</button>
            </div>
          <div className="button-group">
            
            <button 
              className="btn btn-primary" 
              onClick={handleNextClick}
              disabled={agreedToTerms !== true}
            >
              Next
            </button>
          </div>
        </div>
      </div>
      {showCancelConfirm && (
        <CancelConfirmDialog
          onConfirm={() => window.electronAPI.closeApp()}
          onDismiss={() => setShowCancelConfirm(false)}
        />
      )}
    </div>
  );
}
