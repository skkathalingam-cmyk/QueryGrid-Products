import React from 'react';
import WizardLayout from '../components/WizardLayout';

// Placeholder: install folder selection, bundle checksum verification and copying the
// QueryGrid Client Configurator / Plugin Extender are implemented in a later step.
export default function InstallSetupScreen({ onPrevious }) {
  return (
    <WizardLayout
      title="Install Setup"
      footerActions={(
        <>
          <button className="btn btn-secondary" onClick={onPrevious}>Previous</button>
          <button className="btn btn-primary" disabled>Install</button>
        </>
      )}
    >
      <p className="setup-intro">Installation steps for the QueryGrid Client will appear here.</p>
    </WizardLayout>
  );
}
