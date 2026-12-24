import React from 'react';
import Sidebar from './Sidebar';
import CancelConfirmDialog from './CancelConfirmDialog';

// Shared sidebar + header/body/footer frame used by every wizard step.
export default function WizardLayout({ title, children, footerActions }) {
  const [showCancelConfirm, setShowCancelConfirm] = React.useState(false);

  return (
    <div className="welcome-license-container">
      <Sidebar />
      <div className="content">
        <div className="content-header">
          <h2>{title}</h2>
        </div>
        <div className="content-body">{children}</div>
        <div className="content-footer">
          <div className="button-group">
            <button className="btn btn-secondary" onClick={() => setShowCancelConfirm(true)}>Cancel</button>
          </div>
          <div className="button-group">{footerActions}</div>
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
