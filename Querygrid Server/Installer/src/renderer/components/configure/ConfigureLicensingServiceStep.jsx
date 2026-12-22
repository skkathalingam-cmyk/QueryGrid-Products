import React from 'react';

export default function ConfigureLicensingServiceStep({
  docbases,
  configuredDocbases,
  serverInfo = {},
  selectedDocbase,
  onSelectDocbase,
  lsPort,
  onLsPortChange,
  validationError,
}) {
  const configuredDocbaseNames = new Set(configuredDocbases);
  const availableDocbases = docbases.filter((docbase) => !configuredDocbaseNames.has(docbase.docbase_name));
  const hasAdminServer = (docbaseName) => serverInfo[docbaseName]?.admin_server === 'installed';

  return (
    <section className="setup-section">
      <p className="setup-intro">Select the docbase to configure for the Licensing Service. The Licensing Service needs a dedicated docbase.</p>
      <div className="configure-options-list">
        {availableDocbases.map((docbase) => {
          const disabled = hasAdminServer(docbase.docbase_name);
          return (
            <label
              key={docbase.docbase_name}
              className={`configure-option-row${selectedDocbase === docbase.docbase_name ? ' selected' : ''}`}
              style={disabled ? { opacity: 0.6, cursor: 'not-allowed' } : undefined}
            >
              <input
                type="radio"
                name="licensing-docbase"
                checked={selectedDocbase === docbase.docbase_name}
                disabled={disabled}
                onChange={() => onSelectDocbase(docbase.docbase_name)}
              />
              <span>
                {docbase.docbase_name} (v{docbase.docbase_version}, admin: {docbase.docbase_superuser_name})
                {disabled && ' — Admin Server installed; uninstall it first'}
              </span>
            </label>
          );
        })}
      </div>
      {availableDocbases.length === 0 && (
        <p className="setup-intro">All available docbases are already configured for the Licensing Service.</p>
      )}
      {selectedDocbase && (
        <div className="database-form">
          <div className="form-field">
            <label htmlFor="licensing-service-port">Licensing Service port</label>
            <input
              id="licensing-service-port"
              type="text"
              maxLength={5}
              value={lsPort}
              onChange={(event) => onLsPortChange(event.target.value)}
            />
          </div>
        </div>
      )}
      {validationError && <p className="connection-status connection-status-error">{validationError}</p>}
      {selectedDocbase && (
        <p className="connection-status connection-status-error">
          Warning: Configuring the Licensing Services will delete all the existing objects from the repository. This action cannot be reversed.
        </p>
      )}
    </section>
  );
}
