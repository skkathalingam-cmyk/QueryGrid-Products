import React, { useState } from 'react';
import WizardLayout from '../components/WizardLayout';
import { useI18n } from '../i18n';

// Screen 1: the endpoint is fixed by the QueryGrid Server configuration; only the superuser login is entered here.
export default function DatabaseConnectionScreen({ steps, onCancel, server, credentials, connection, onConnectionChange, onPrevious, onNext }) {
  const { t } = useI18n();
  const [username, setUsername] = useState(credentials.username);
  const [password, setPassword] = useState(credentials.password);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState(connection);

  const changed = username !== credentials.username || password !== credentials.password;
  const connected = Boolean(status?.success) && !changed;

  const updateField = (setter) => (event) => {
    setter(event.target.value);
    setStatus(null);
  };

  const testConnection = async (event) => {
    event.preventDefault();
    setTesting(true);
    setStatus(null);
    const nextCredentials = { username: username.trim(), password };
    try {
      const result = await window.electronAPI.testDatabaseConnection(nextCredentials);
      setStatus(result);
      onConnectionChange(result.success ? nextCredentials : { username: '', password: '' }, result.success ? result : null);
      if (result.success) setUsername(nextCredentials.username);
    } catch (error) {
      const result = { success: false, message: error.message, docbases: [] };
      setStatus(result);
      onConnectionChange({ username: '', password: '' }, null);
    } finally {
      setTesting(false);
    }
  };

  return (
    <WizardLayout
      steps={steps}
      activeStep="database"
      title={t('database.title')}
      onCancel={onCancel}
      footerStart={!connected && <span className="footer-hint">{t('database.testRequired')}</span>}
      footerActions={(
        <>
          <button type="button" className="btn btn-secondary" onClick={onPrevious} disabled={testing}>{t('common.back')}</button>
          <button type="button" className="btn btn-primary" onClick={onNext} disabled={!connected || testing || status.docbases.length === 0}>{t('common.next')}</button>
        </>
      )}
    >
      <section className="setup-section">
        <p className="setup-intro">{t('database.intro')}</p>
        <form className="database-form" onSubmit={testConnection}>
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="db-host">{t('database.host')}</label>
              <input id="db-host" value={server.config.DB_HOST || ''} readOnly disabled />
            </div>
            <div className="form-field form-field-port">
              <label htmlFor="db-port">{t('database.port')}</label>
              <input id="db-port" value={server.config.DB_PORT || ''} readOnly disabled />
            </div>
          </div>
          <p className="field-hint">{t('database.endpointHint')}</p>
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="db-username">{t('database.username')}</label>
              <input id="db-username" value={username} onChange={updateField(setUsername)} autoComplete="off" spellCheck="false" disabled={testing} />
            </div>
            <div className="form-field">
              <label htmlFor="db-password">{t('database.password')}</label>
              <input id="db-password" type="password" value={password} onChange={updateField(setPassword)} autoComplete="off" disabled={testing} />
            </div>
          </div>
          <div className="connection-test-actions">
            <button type="submit" className="btn btn-primary" disabled={testing || !username.trim() || !password}>
              {testing ? t('database.testing') : t('database.test')}
            </button>
          </div>
        </form>

        {status && (
          <p className={`connection-status${status.success ? '' : ' connection-status-error'}`} role={status.success ? 'status' : 'alert'}>
            {status.success ? t('database.success') : status.message}
          </p>
        )}

        {connected && (
          <div className="setup-summary">
            <h3>{t('database.configuredDocbases')}</h3>
            {status.docbases.length > 0 ? (
              <ul className="docbase-chips">
                {status.docbases.map((name) => (
                  <li key={name} className="docbase-chip">{name}</li>
                ))}
              </ul>
            ) : (
              <p>{t('database.noDocbases')}</p>
            )}
          </div>
        )}
      </section>
    </WizardLayout>
  );
}
