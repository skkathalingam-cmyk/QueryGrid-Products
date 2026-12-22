import React from 'react';

export default function DocbaseDetailsStep({ docbase, onDocbaseChange, isPrimary, onPrimaryChange, validationError }) {
  return (
    <section className="setup-section">
      <p className="setup-intro">Enter the docbase information to add to your QueryGrid Server.</p>
      <div className="database-form">
        <label className="test-connection-option">
          <input type="checkbox" checked={isPrimary} onChange={(event) => onPrimaryChange(event.target.checked)} />
          Set as the primary docbase
        </label>
        <p className="setup-intro">The docbase superuser name and password must match the database server's superuser credentials.</p>
        {validationError && <p className="connection-status connection-status-error">{validationError}</p>}
        <div className="form-field">
          <label htmlFor="docbase-name">Docbase name</label>
          <input
            id="docbase-name"
            type="text"
            value={docbase.name}
            onChange={(event) => onDocbaseChange('name', event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor="docbase-superuser-name">Superuser name</label>
          <input
            id="docbase-superuser-name"
            type="text"
            value={docbase.superuserName}
            onChange={(event) => onDocbaseChange('superuserName', event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor="docbase-superuser-password">Superuser password</label>
          <input
            id="docbase-superuser-password"
            type="password"
            value={docbase.superuserPassword}
            onChange={(event) => onDocbaseChange('superuserPassword', event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor="docbase-version">Docbase version</label>
          <input id="docbase-version" type="text" value={docbase.version} readOnly />
        </div>
        <div className="form-field">
          <label htmlFor="docbase-server-port">Server port</label>
          <input
            id="docbase-server-port"
            type="text"
            maxLength={4}
            value={docbase.serverPort}
            onChange={(event) => onDocbaseChange('serverPort', event.target.value)}
          />
        </div>
      </div>
    </section>
  );
}
