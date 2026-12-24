import React from 'react';
import WizardLayout from '../components/WizardLayout';

export default function HomeScreen({ onConfigure }) {
  return (
    <WizardLayout
      title="Welcome to QueryGrid Client Configurator"
      footerActions={<button className="btn btn-primary" onClick={onConfigure}>Configure</button>}
    >
      <section className="setup-section welcome-panel">
        <h3>QueryGrid Client Configurator 27.1</h3>
        <p className="welcome-instruction">
          Install or remove the QueryGrid Client Server for configured docbases on this system.
        </p>
        <p className="welcome-instruction">
          The configurator reads your existing QueryGrid Server configuration and verifies access to its database before making changes.
        </p>
      </section>
    </WizardLayout>
  );
}
