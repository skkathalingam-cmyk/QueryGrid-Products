import React, { useEffect, useState } from 'react';
import Sidebar from '../components/Sidebar';
import CancelConfirmDialog from '../components/CancelConfirmDialog';
import InstallOverviewStep from '../components/install/InstallOverviewStep';
import JavaLocationStep from '../components/install/JavaLocationStep';
import DatabaseConnectionStep from '../components/install/DatabaseConnectionStep';
import InstallationProgressStep from '../components/install/InstallationProgressStep';

export default function InstallSetupScreen({ onPrevious }) {
  const [step, setStep] = useState(0);
  const [javaPath, setJavaPath] = useState('');
  const [serverPath, setServerPath] = useState('C:\\QueryGrid');
  const [database, setDatabase] = useState({
    type: 'MySQL',
    host: 'localhost',
    port: '3306',
    username: '',
    password: '',
  });
  const [connectionResult, setConnectionResult] = useState(null);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [installation, setInstallation] = useState({ progress: 0, status: '', logs: [], error: '', failed: false });
  const [hasStartedInstallation, setHasStartedInstallation] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const updateDatabase = (field, value) => {
    setDatabase((currentDatabase) => ({ ...currentDatabase, [field]: value }));
    setConnectionResult(null);
  };

  // Guarantees the product files always land under a "QueryGrid" folder, even if the user
  // picks a bare drive/folder (e.g. "C:\") via Browse or typing.
  const ensureQueryGridFolder = (rawPath) => {
    const trimmed = rawPath.trim().replace(/[\\/]+$/, '');
    return /(^|[\\/])querygrid$/i.test(trimmed) ? trimmed : `${trimmed}\\QueryGrid`;
  };

  const handleNext = async () => {
    if (step === 1 && !javaPath.trim()) {
      return;
    }

    if (step === 2) {
      await window.electronAPI.logInstallerEvent('INFO', `User initiated installation with MySQL host ${database.host}:${database.port} and user ${database.username}.`);
      setStep(3);
      setInstallation({ progress: 0, status: 'Starting installation...', logs: [], error: '', failed: false });
      setHasStartedInstallation(true);
      return;
    }

    if (step === 0) {
      const normalizedPath = ensureQueryGridFolder(serverPath);
      setServerPath(normalizedPath);
      await window.electronAPI.logInstallerEvent('INFO', `User confirmed ${normalizedPath} as the installation directory.`);
      setStep(1);
      return;
    }

    await window.electronAPI.logInstallerEvent('INFO', `User confirmed ${javaPath} as the Java location.`);
    setStep((currentStep) => Math.min(currentStep + 1, 3));
  };

  useEffect(() => {
    if (!hasStartedInstallation) {
      return undefined;
    }

    const unsubscribe = window.electronAPI.onInstallationProgress((update) => {
      setInstallation((currentInstallation) => ({
        ...currentInstallation,
        progress: update.progress,
        status: update.status,
        logs: update.log ? [...currentInstallation.logs, update.log] : currentInstallation.logs,
        failed: currentInstallation.failed || Boolean(update.failed),
      }));
    });

    const startInstallation = async () => {
      const result = await window.electronAPI.installQueryGridServer({ serverPath, javaPath, database });
      if (!result.success) {
        setInstallation((currentInstallation) => ({ ...currentInstallation, progress: 100, failed: true, error: result.message, status: '' }));
      }
    };

    const frame = requestAnimationFrame(startInstallation);
    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
    };
  }, [hasStartedInstallation, serverPath, javaPath, database]);

  const handlePrevious = async () => {
    if (step === 0) {
      await window.electronAPI.logInstallerEvent('INFO', 'User returned from the installation setup to service selection.');
      onPrevious();
      return;
    }

    await window.electronAPI.logInstallerEvent('INFO', `User returned from ${step === 2 ? 'database server connection' : 'Java location'} to the previous setup step.`);
    setStep((currentStep) => currentStep - 1);
  };

  const handleTestConnection = async () => {
    if (!database.host.trim() || !database.port.trim() || !database.username.trim() || !database.password) {
      await window.electronAPI.logInstallerEvent('WARN', 'MySQL connection test was requested with incomplete credentials.');
      setConnectionResult({ success: false, message: 'Enter the host, port, user name, and password before testing the connection.' });
      return;
    }

    setIsTestingConnection(true);
    setConnectionResult(null);
    const result = await window.electronAPI.testMySqlConnection(database);
    setConnectionResult(result);
    setIsTestingConnection(false);
  };

  const selectFolder = async (setPath, locationName) => {
    const selectedPath = await window.electronAPI.selectFolder();
    if (selectedPath) {
      setPath(selectedPath);
      await window.electronAPI.logInstallerEvent('INFO', `User selected ${selectedPath} as the ${locationName}.`);
    } else {
      await window.electronAPI.logInstallerEvent('INFO', `User cancelled ${locationName} selection.`);
    }
  };

  const canContinue = (step !== 1 || javaPath.trim().length > 0)
    && (step !== 2 || connectionResult?.success === true);

  const screenTitle = ['Install QueryGrid Server', 'Java Location', 'Database Server Connection', 'Installation'][step];

  return (
    <div className="welcome-license-container">
      <Sidebar />

      <div className="content">
        <div className="content-header">
          <h2>{screenTitle}</h2>
        </div>

        <div className="content-body">
          {step === 0 && (
            <InstallOverviewStep
              serverPath={serverPath}
              onServerPathChange={setServerPath}
              onBrowse={() => selectFolder(setServerPath, 'installation directory')}
            />
          )}
          {step === 1 && (
            <JavaLocationStep
              javaPath={javaPath}
              onJavaPathChange={setJavaPath}
              onBrowse={() => selectFolder(setJavaPath, 'Java location')}
            />
          )}
          {step === 2 && (
            <DatabaseConnectionStep
              database={database}
              connectionResult={connectionResult}
              isTestingConnection={isTestingConnection}
              onDatabaseChange={updateDatabase}
              onTestConnection={handleTestConnection}
            />
          )}
          {step === 3 && <InstallationProgressStep {...installation} />}
        </div>

        <div className="content-footer">
          <button className="btn btn-secondary" onClick={() => setShowCancelConfirm(true)}>Cancel</button>
          <div className="button-group">
            {step < 3 && <button className="btn btn-secondary" onClick={handlePrevious}>Previous</button>}
            {step < 2 && <button className="btn btn-primary" onClick={handleNext} disabled={!canContinue}>Next</button>}
            {step === 2 && <button className="btn btn-primary" onClick={handleNext} disabled={!canContinue}>Install</button>}
            {step === 3 && (installation.failed || installation.error) && (
              <>
                <button className="btn btn-secondary" onClick={onPrevious}>Back to Home</button>
                <button className="btn btn-primary" onClick={() => window.electronAPI.closeApp({ reason: 'Installation failed and the installer was closed by the user.', level: 'WARN', logTarget: 'install' })}>Close</button>
              </>
            )}
            {step === 3 && installation.progress === 100 && !installation.failed && !installation.error && (
              <>
                <button className="btn btn-secondary" onClick={onPrevious}>Back to Home</button>
                <button className="btn btn-primary" onClick={() => window.electronAPI.closeApp('Installation finished and the installer was closed by the user.')}>Finish</button>
              </>
            )}
          </div>
        </div>
      </div>

      {showCancelConfirm && (
        <CancelConfirmDialog
          onConfirm={() => window.electronAPI.closeApp()}
          onDismiss={() => setShowCancelConfirm(false)}
        />
      )}
    </div>
  );
}
