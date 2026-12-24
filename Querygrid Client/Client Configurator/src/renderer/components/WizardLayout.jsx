import React from 'react';
import Sidebar from './Sidebar';
import ExitConfirmDialog from './ExitConfirmDialog';

// Shared sidebar + header/body/footer frame used by every configurator step.
export default function WizardLayout({ title, children, footerActions }) {
  const [showExitConfirm, setShowExitConfirm] = React.useState(false);

  return (
    <div className="home-container">
      <Sidebar />
      <div className="content">
        <div className="content-header">
          <h2>{title}</h2>
        </div>
        <div className="content-body">{children}</div>
        <div className="content-footer">
          <button className="btn btn-secondary" onClick={() => setShowExitConfirm(true)}>Cancel</button>
          <div className="button-group">{footerActions}</div>
        </div>
      </div>
      {showExitConfirm && (
        <ExitConfirmDialog
          onConfirm={() => window.electronAPI.closeApp()}
          onDismiss={() => setShowExitConfirm(false)}
        />
      )}
    </div>
  );
}
