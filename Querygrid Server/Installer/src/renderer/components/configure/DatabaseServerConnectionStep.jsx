import React from 'react';

export default function DatabaseServerConnectionStep({ database, connectionResult, isTestingConnection, onDatabaseChange, onTestConnection }) {
  return (
    <section className="setup-section">
      <p className="setup-intro">Enter the Superuser credentials for the Database Server loaded from your existing configuration.</p>
      <div className="database-form">
        <div className="form-row">
          <div className="form-field">
            <label htmlFor="configure-database-host">Host name</label>
            <input id="configure-database-host" type="text" value={database.host} readOnly />
          </div>
          <div className="form-field form-field-port">
            <label htmlFor="configure-database-port">Port</label>
            <input id="configure-database-port" type="text" value={database.port} readOnly />
          </div>
        </div>
        <div className="form-field">
          <label htmlFor="configure-database-user">Superuser name</label>
          <input id="configure-database-user" type="text" value={database.username} onChange={(event) => onDatabaseChange('username', event.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="configure-database-password">Superuser password</label>
          <input id="configure-database-password" type="password" value={database.password} onChange={(event) => onDatabaseChange('password', event.target.value)} />
        </div>
      </div>
      <div className="connection-test-actions">
        <button className="btn btn-secondary" type="button" onClick={onTestConnection} disabled={isTestingConnection}>
          {isTestingConnection ? 'Testing...' : 'Test Connection'}
        </button>
      </div>
      {connectionResult && (
        <p className={`connection-status${connectionResult.success ? '' : ' connection-status-error'}`}>
          {connectionResult.message}
        </p>
      )}
    </section>
  );
}
