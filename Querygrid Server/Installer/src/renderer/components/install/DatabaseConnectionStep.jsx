import React from 'react';

export default function DatabaseConnectionStep({ database, connectionResult, isTestingConnection, onDatabaseChange, onTestConnection }) {
  return (
    <section className="setup-section">
      <p className="setup-intro">Enter the Database Server connection information. <br/> </p>
      <div className="database-form">
        <div className="form-field">
          <label htmlFor="database-type">Database type</label>
          <input id="database-type" type="text" value={database.type} readOnly />
        </div>
        <div className="form-row">
          <div className="form-field">
            <label htmlFor="database-host">Host name</label>
            <input id="database-host" type="text" value={database.host} onChange={(event) => onDatabaseChange('host', event.target.value)} />
          </div>
          <div className="form-field form-field-port">
            <label htmlFor="database-port">Port</label>
            <input id="database-port" type="text" value={database.port} onChange={(event) => onDatabaseChange('port', event.target.value)} />
          </div>
        </div>
        <div className="form-field">
          <label htmlFor="database-user">MySQL user name</label>
          <input id="database-user" type="text" value={database.username} onChange={(event) => onDatabaseChange('username', event.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="database-password">MySQL password</label>
          <input id="database-password" type="password" value={database.password} onChange={(event) => onDatabaseChange('password', event.target.value)} />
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
