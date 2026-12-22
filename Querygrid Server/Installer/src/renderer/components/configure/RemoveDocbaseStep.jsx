import React from 'react';

export default function RemoveDocbaseStep({ docbases, selectedDocbase, onSelectDocbase, docbaseSuperuserPassword, onDocbaseSuperuserPasswordChange }) {
  const selectedRecord = docbases.find((docbase) => docbase.docbase_name === selectedDocbase);

  return (
    <section className="setup-section">
      <p className="setup-intro">Select the docbase you want to remove from your QueryGrid Server.</p>
      <div className="configure-options-list">
        {docbases.map((docbase) => (
          <label
            key={docbase.docbase_name}
            className={`configure-option-row${selectedDocbase === docbase.docbase_name ? ' selected' : ''}`}
          >
            <input
              type="radio"
              name="remove-docbase"
              checked={selectedDocbase === docbase.docbase_name}
              onChange={() => onSelectDocbase(docbase.docbase_name)}
            />
            <span>{docbase.docbase_name} (v{docbase.docbase_version}, superuser: {docbase.docbase_superuser_name})</span>
          </label>
        ))}
      </div>

      {selectedRecord && (
        <>
          <p className="connection-status connection-status-error">
            Warning: Removing this docbase will permanently delete all objects and data configured in it. This action cannot be reversed.
          </p>
          <div className="database-form">
            <p className="setup-intro">Authenticate with the docbase superuser credentials to confirm removal.</p>
            <div className="form-field">
              <label htmlFor="remove-docbase-superuser">Docbase superuser name</label>
              <input id="remove-docbase-superuser" type="text" value={selectedRecord.docbase_superuser_name} readOnly />
            </div>
            <div className="form-field">
              <label htmlFor="remove-docbase-password">Docbase superuser password</label>
              <input
                id="remove-docbase-password"
                type="password"
                value={docbaseSuperuserPassword}
                onChange={(event) => onDocbaseSuperuserPasswordChange(event.target.value)}
              />
            </div>
          </div>
        </>
      )}
    </section>
  );
}
