import React, { useEffect, useState } from 'react';
import Sidebar from '../components/Sidebar';
import CancelConfirmDialog from '../components/CancelConfirmDialog';
import ConfigureLoadingScreen from './ConfigureLoadingScreen';
import DatabaseServerConnectionStep from '../components/configure/DatabaseServerConnectionStep';
import InstallationProgressStep from '../components/install/InstallationProgressStep';

const STEP_TEST_CONNECTION = 'test-connection';
const STEP_PROGRESS = 'progress';

export default function UninstallScreen({ onPrevious }) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [serverConfig, setServerConfig] = useState(null);
  const [step, setStep] = useState(STEP_TEST_CONNECTION);
  const [database, setDatabase] = useState({ host: '', port: '', username: '', password: '' });
  const [connectionResult, setConnectionResult] = useState(null);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [removeCompanionApplications, setRemoveCompanionApplications] = useState(false);
  const [uninstallation, setUninstallation] = useState({ progress: 0, status: '', logs: [], error: '', failed: false });
  const [hasStartedUninstall, setHasStartedUninstall] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const handleLoaded = (result) => {
    setServerConfig(result);
    setDatabase({
      host: result.config.DB_HOST || '',
      port: result.config.DB_PORT || '',
      username: '',
      password: '',
    });
    setIsLoaded(true);
  };

  const updateDatabase = (field, value) => {
    setDatabase((current) => ({ ...current, [field]: value }));
    setConnectionResult(null);
  };

  const handleTestConnection = async () => {
    if (!database.username.trim() || !database.password) {
      await window.electronAPI.logUninstallEvent('WARN', 'Database server connection test was requested with incomplete credentials.');
      setConnectionResult({ success: false, message: 'Enter the superuser name and password before testing the connection.' });
      return;
    }

    setIsTestingConnection(true);
    setConnectionResult(null);
    const result = await window.electronAPI.testUninstallConnection(database);
    setConnectionResult(result);
    setIsTestingConnection(false);
  };

  const startUninstall = async () => {
    await window.electronAPI.logUninstallEvent(
      'INFO',
      `User initiated uninstallation using database host ${database.host}:${database.port}; companion application removal ${removeCompanionApplications ? 'enabled' : 'disabled'}.`
    );
    setUninstallation({ progress: 0, status: 'Starting uninstallation...', logs: [], error: '', failed: false });
    setStep(STEP_PROGRESS);
    setHasStartedUninstall(true);
  };

  useEffect(() => {
    if (!hasStartedUninstall) {
      return undefined;
    }

    const unsubscribe = window.electronAPI.onUninstallationProgress((update) => {
      setUninstallation((current) => ({
        ...current,
        progress: update.progress,
        status: update.status,
        logs: update.log ? [...current.logs, update.log] : current.logs,
        failed: current.failed || Boolean(update.failed),
      }));
    });

    const runUninstall = async () => {
      const result = await window.electronAPI.uninstallQueryGridServer(database, removeCompanionApplications);
      if (result.cancelled) {
        setUninstallation({ progress: 0, status: '', logs: [], error: '', failed: false });
        setStep(STEP_TEST_CONNECTION);
      } else if (result.success && removeCompanionApplications) {
        await window.electronAPI.closeApp({
          reason: 'Full QueryGrid Server and companion application uninstallation completed.',
          level: 'INFO',
          logTarget: 'uninstall',
        });
      } else if (!result.success) {
        setUninstallation((current) => ({ ...current, progress: 100, failed: true, error: result.message, status: '' }));
      }
      setHasStartedUninstall(false);
    };

    const frame = requestAnimationFrame(runUninstall);
    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasStartedUninstall]);

  const handlePrevious = async () => {
    await window.electronAPI.logUninstallEvent('INFO', 'User returned from the uninstall screen to service selection.');
    onPrevious();
  };

  if (!isLoaded) {
    return (
      <ConfigureLoadingScreen
        appTitle="QueryGrid Server Uninstaller"
        logEvent={window.electronAPI.logUninstallEvent}
        closeLogTarget="uninstall"
        onNext={handleLoaded}
      />
    );
  }

  const canStartUninstall = connectionResult?.success === true;
  const stepTitle = step === STEP_TEST_CONNECTION ? 'Database Server Connection' : 'Uninstalling QueryGrid Server';

  return (
    <div className="welcome-license-container">
      <Sidebar />

      <div className="content">
        <div className="content-header">
          <h2>{stepTitle}</h2>
        </div>

        <div className="content-body">
          {step === STEP_TEST_CONNECTION && (
            <>
              <p className="connection-status connection-status-error">
                Warning: Uninstalling QueryGrid Server will permanently delete all configured docbases and remove the
                entire server directory from this computer. This action cannot be undone.
              </p>
              <DatabaseServerConnectionStep
                database={database}
                connectionResult={connectionResult}
                isTestingConnection={isTestingConnection}
                onDatabaseChange={updateDatabase}
                onTestConnection={handleTestConnection}
              />
              <label className="test-connection-option">
                <input
                  type="checkbox"
                  checked={removeCompanionApplications}
                  onChange={(event) => setRemoveCompanionApplications(event.target.checked)}
                />
                Also uninstall the Admin Server, Configurator, and QueryGrid Server applications
              </label>
            </>
          )}
          {step === STEP_PROGRESS && <InstallationProgressStep {...uninstallation} introText="Uninstalling QueryGrid Server. This may take a few moments." errorLabel="Uninstallation failed" />}
        </div>

        <div className="content-footer">
          <button className="btn btn-secondary" onClick={() => setShowCancelConfirm(true)}>Cancel</button>
          <div className="button-group">
            {step === STEP_TEST_CONNECTION && (
              <>
                <button className="btn btn-secondary" onClick={handlePrevious}>Previous</button>
                <button className="btn btn-primary" onClick={startUninstall} disabled={!canStartUninstall}>Uninstall</button>
              </>
            )}
            {step === STEP_PROGRESS && !hasStartedUninstall && (uninstallation.failed || uninstallation.error) && (
              <>
                <button className="btn btn-secondary" onClick={onPrevious}>Back to Home</button>
                <button className="btn btn-primary" onClick={() => window.electronAPI.closeApp({ reason: 'Uninstallation failed and the installer was closed by the user.', level: 'WARN', logTarget: 'uninstall' })}>Close</button>
              </>
            )}
            {step === STEP_PROGRESS && uninstallation.progress === 100 && !uninstallation.failed && !uninstallation.error && (
              <>
                <button className="btn btn-secondary" onClick={onPrevious}>Back to Home</button>
                <button className="btn btn-primary" onClick={() => window.electronAPI.closeApp({ reason: 'Uninstallation finished and the installer was closed by the user.', level: 'INFO', logTarget: 'uninstall' })}>Finish</button>
              </>
            )}
          </div>
        </div>
      </div>

      {showCancelConfirm && (
        <CancelConfirmDialog
          onConfirm={() => window.electronAPI.closeApp({ reason: 'Uninstallation Aborted due to user quitting the installer.', level: 'WARN', logTarget: 'uninstall' })}
          onDismiss={() => setShowCancelConfirm(false)}
        />
      )}
    </div>
  );
}
