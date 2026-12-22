import React from 'react';

export default function ConfigureLicensingServiceStep({ docbases, configuredDocbases, selectedDocbase, onSelectDocbase }) {
  const configuredDocbaseNames = new Set(configuredDocbases);
  const availableDocbases = docbases.filter((docbase) => !configuredDocbaseNames.has(docbase.docbase_name));

  return (
    <section className="setup-section">
      <p className="setup-intro">Select the docbase to configure for the Licensing Service.</p>
      <div className="configure-options-list">
        {availableDocbases.map((docbase) => (
          <label
            key={docbase.docbase_name}
            className={`configure-option-row${selectedDocbase === docbase.docbase_name ? ' selected' : ''}`}
          >
            <input
              type="radio"
              name="licensing-docbase"
              checked={selectedDocbase === docbase.docbase_name}
              onChange={() => onSelectDocbase(docbase.docbase_name)}
            />
            <span>{docbase.docbase_name} (v{docbase.docbase_version}, admin: {docbase.docbase_superuser_name})</span>
          </label>
        ))}
      </div>
      {availableDocbases.length === 0 && (
        <p className="setup-intro">All available docbases are already configured for the Licensing Service.</p>
      )}
      {selectedDocbase && (
        <p className="connection-status connection-status-error">
          Warning: Configuring the Licensing Services will delete all the existing objects from the repository. This action cannot be reversed.
        </p>
      )}
    </section>
  );
}