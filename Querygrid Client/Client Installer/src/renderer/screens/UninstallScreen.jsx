import React from 'react';
import WizardLayout from '../components/WizardLayout';

// Placeholder: uninstall flow is implemented in a later step.
export default function UninstallScreen({ onPrevious }) {
  return (
    <WizardLayout
      title="Uninstall"
      footerActions={(
        <>
          <button className="btn btn-secondary" onClick={onPrevious}>Previous</button>
          <button className="btn btn-primary" disabled>Uninstall</button>
        </>
      )}
    >
      <p className="setup-intro">Uninstall steps for the QueryGrid Client will appear here.</p>
    </WizardLayout>
  );
}
