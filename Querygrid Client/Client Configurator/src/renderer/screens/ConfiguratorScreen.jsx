import React from 'react';
import WizardLayout from '../components/WizardLayout';

// Placeholder: docbase selection, Admin Server link, bind address/port and Client-Server
// install/uninstall are implemented in a later step.
export default function ConfiguratorScreen({ onPrevious }) {
  return (
    <WizardLayout
      title="Configure Client Server"
      footerActions={(
        <>
          <button className="btn btn-secondary" onClick={onPrevious}>Previous</button>
          <button className="btn btn-primary" disabled>Next</button>
        </>
      )}
    >
      <section className="setup-section">
        <p className="welcome-instruction">Client Server configuration steps will appear here.</p>
      </section>
    </WizardLayout>
  );
}
