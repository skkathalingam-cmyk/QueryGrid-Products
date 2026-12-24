import React from 'react';
import WizardLayout from '../components/WizardLayout';

// Placeholder: superuser credential entry and the database connection test are implemented in a later step.
export default function DatabaseConnectionScreen({ onPrevious, onNext }) {
  return (
    <WizardLayout
      title="Database Server Connection"
      footerActions={(
        <>
          <button className="btn btn-secondary" onClick={onPrevious}>Previous</button>
          <button className="btn btn-primary" onClick={onNext}>Next</button>
        </>
      )}
    >
      <section className="setup-section">
        <p className="welcome-instruction">Database server connection details will appear here.</p>
      </section>
    </WizardLayout>
  );
}
