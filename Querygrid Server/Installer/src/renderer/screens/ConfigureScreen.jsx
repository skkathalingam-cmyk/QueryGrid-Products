import React, { useEffect, useState } from 'react';
import Sidebar from '../components/Sidebar';
import CancelConfirmDialog from '../components/CancelConfirmDialog';
import ConfigureLoadingScreen from './ConfigureLoadingScreen';
import ConfigureOptionsStep from '../components/configure/ConfigureOptionsStep';
import DatabaseServerConnectionStep from '../components/configure/DatabaseServerConnectionStep';
import DocbaseDetailsStep from '../components/configure/DocbaseDetailsStep';
import RemoveDocbaseStep from '../components/configure/RemoveDocbaseStep';
import ConfigureLicensingServiceStep from '../components/configure/ConfigureLicensingServiceStep';
import InstallationProgressStep from '../components/install/InstallationProgressStep';

const STEP_OPTIONS = 'options';
const STEP_TEST_CONNECTION = 'test-connection';
const STEP_DOCBASE_FORM = 'docbase-form';
const STEP_REMOVE_SELECT = 'remove-select';
const STEP_LICENSING_SELECT = 'licensing-select';
const STEP_PROGRESS = 'progress';

export default function ConfigureScreen({ onPrevious }) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [serverConfig, setServerConfig] = useState(null);
  const [step, setStep] = useState(STEP_TEST_CONNECTION);
  const [selectedOption, setSelectedOption] = useState('add');
  const [database, setDatabase] = useState({ host: '', port: '', username: '', password: '' });
  const [connectionResult, setConnectionResult] = useState(null);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [docbaseRecords, setDocbaseRecords] = useState([]);
  const [docbaseForm, setDocbaseForm] = useState({ name: '', superuserName: '', superuserPassword: '', version: '', serverPort: '' });
  const [isPrimary, setIsPrimary] = useState(false);
  const [docbaseValidationError, setDocbaseValidationError] = useState('');
  const [selectedRemoveDocbase, setSelectedRemoveDocbase] = useState('');
  const [selectedLicensingDocbase, setSelectedLicensingDocbase] = useState('');
  const [licensingConfiguredDocbases, setLicensingConfiguredDocbases] = useState([]);
  const [qgServerInfo, setQgServerInfo] = useState({});
  const [lsPort, setLsPort] = useState('8443');
  const [removeDocbasePassword, setRemoveDocbasePassword] = useState('');
  const [configuration, setConfiguration] = useState({ progress: 0, status: '', logs: [], error: '', failed: false });
  const [hasStartedConfiguration, setHasStartedConfiguration] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const handleLoaded = (result) => {
    setServerConfig(result);
    setDatabase({
      host: result.config.DB_HOST || '',
      port: result.config.DB_PORT || '',
      username: '',
      password: '',
    });
    setDocbaseForm((current) => ({ ...current, version: result.config.SERVER_VERSION || '' }));
    setIsLoaded(true);
  };

  const updateDatabase = (field, value) => {
    setDatabase((current) => ({ ...current, [field]: value }));
    setConnectionResult(null);
  };

  const updateDocbaseForm = (field, value) => {
    setDocbaseForm((current) => ({ ...current, [field]: value }));
    setDocbaseValidationError('');
  };

  const selectRemoveDocbase = (docbaseName) => {
    setSelectedRemoveDocbase(docbaseName);
    setRemoveDocbasePassword('');
  };

  const handleTestConnection = async () => {
    if (!database.username.trim() || !database.password) {
      await window.electronAPI.logConfigureEvent('WARN', 'Database server connection test was requested with incomplete credentials.');
      setConnectionResult({ success: false, message: 'Enter the superuser name and password before testing the connection.' });
      return;
    }

    setIsTestingConnection(true);
    setConnectionResult(null);
    const result = await window.electronAPI.testDatabaseServerConnection(database);
    setConnectionResult(result);
    setIsTestingConnection(false);

    if (result.success) {
      const recordsResult = await window.electronAPI.fetchDocbaseRecords(database);
      if (recordsResult.success) {
        setDocbaseRecords(recordsResult.records);
      }
    }
  };

  const handleOptionsNext = async () => {
    await window.electronAPI.logConfigureEvent('INFO', `User selected the ${selectedOption} configuration option.`);
    if (selectedOption === 'licensing') {
      setLicensingConfiguredDocbases(await window.electronAPI.getLicensingConfiguredDocbases());
      setQgServerInfo(await window.electronAPI.readQgServerInfo());
      setSelectedLicensingDocbase('');
      setLsPort('8443');
      setDocbaseValidationError('');
    }
    setStep(selectedOption === 'add'
      ? STEP_DOCBASE_FORM
      : selectedOption === 'remove'
        ? STEP_REMOVE_SELECT
        : STEP_LICENSING_SELECT);
  };

  const handleTestConnectionNext = async () => {
    await window.electronAPI.logConfigureEvent('INFO', 'User confirmed the database server connection.');
    setStep(STEP_OPTIONS);
  };

  const startConfiguration = async () => {
    if (selectedOption === 'add') {
      const docbaseNamePattern = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
      if (!docbaseNamePattern.test(docbaseForm.name.trim())) {
        setDocbaseValidationError('Docbase name must start with a letter and contain only letters, numbers, and underscores.');
        return;
      }

      const portNumber = Number(docbaseForm.serverPort);
      if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) {
        setDocbaseValidationError('Server port must be a whole number between 1 and 65535.');
        return;
      }

      const usedPorts = await window.electronAPI.getUsedDocbasePorts();
      const conflict = usedPorts.find((entry) => entry.port === portNumber);
      if (conflict) {
        setDocbaseValidationError(`Port is already in use by docbase ${conflict.docbaseName} (${conflict.kind} port).`);
        return;
      }

      const matchesServerSuperuser = docbaseForm.superuserName.trim() === database.username.trim()
        && docbaseForm.superuserPassword === database.password;

      if (!matchesServerSuperuser) {
        await window.electronAPI.logConfigureEvent('WARN', `Docbase superuser credentials for ${docbaseForm.name} did not match the database server's superuser credentials.`);
        setDocbaseValidationError("The docbase superuser name and password must match the database server's superuser credentials.");
        return;
      }
    }

    if (selectedOption === 'licensing') {
      const lsPortNumber = Number(lsPort);
      if (!Number.isInteger(lsPortNumber) || lsPortNumber < 1 || lsPortNumber > 65535) {
        setDocbaseValidationError('Licensing Service port must be a whole number between 1 and 65535.');
        return;
      }
      const conflict = (await window.electronAPI.getUsedDocbasePorts()).find((entry) => entry.port === lsPortNumber);
      if (conflict) {
        setDocbaseValidationError(`Port ${lsPortNumber} is already in use by docbase ${conflict.docbaseName} (${conflict.kind} port).`);
        return;
      }
    }

    setDocbaseValidationError('');
    await window.electronAPI.logConfigureEvent(
      'INFO',
      selectedOption === 'add'
        ? `User initiated docbase creation for ${docbaseForm.name}.`
        : selectedOption === 'remove'
          ? `User initiated docbase removal for ${selectedRemoveDocbase}.`
          : `User initiated Licensing Service configuration for ${selectedLicensingDocbase}.`
    );
    setConfiguration({ progress: 0, status: 'Starting configuration...', logs: [], error: '', failed: false });
    setStep(STEP_PROGRESS);
    setHasStartedConfiguration(true);
  };

  useEffect(() => {
    if (!hasStartedConfiguration) {
      return undefined;
    }

    const unsubscribe = window.electronAPI.onConfigurationProgress((update) => {
      setConfiguration((current) => ({
        ...current,
        progress: update.progress,
        status: update.status,
        logs: update.log ? [...current.logs, update.log] : current.logs,
        failed: current.failed || Boolean(update.failed),
      }));
    });

    const runConfiguration = async () => {
      const result = selectedOption === 'add'
        ? await window.electronAPI.addDocbase({
          ...database,
          docbaseName: docbaseForm.name,
          docbaseSuperuserName: docbaseForm.superuserName,
          docbaseSuperuserPassword: docbaseForm.superuserPassword,
          docbaseVersion: docbaseForm.version,
          serverPort: docbaseForm.serverPort,
          dbType: serverConfig?.config?.DB_TYPE || '',
          isPrimary,
        })
        : selectedOption === 'remove'
          ? await window.electronAPI.removeDocbase({
            ...database,
            docbaseName: selectedRemoveDocbase,
            docbaseSuperuserName: docbaseRecords.find((docbase) => docbase.docbase_name === selectedRemoveDocbase)?.docbase_superuser_name || '',
            docbaseSuperuserPassword: removeDocbasePassword,
          })
          : await window.electronAPI.configureLicensingService({
            ...database,
            docbaseName: selectedLicensingDocbase,
            lsPort: Number(lsPort),
          });

      if (!result.success) {
        setConfiguration((current) => ({ ...current, progress: 100, failed: true, error: result.message, status: '' }));
      } else if (result.systemCredentials) {
        setConfiguration((current) => ({ ...current, systemCredentials: result.systemCredentials }));
      }
      setHasStartedConfiguration(false);
    };

    const frame = requestAnimationFrame(runConfiguration);
    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasStartedConfiguration]);

  const handlePrevious = async () => {
    if (step === STEP_TEST_CONNECTION) {
      await window.electronAPI.logConfigureEvent('INFO', 'User returned from the configuration screen to service selection.');
      onPrevious();
      return;
    }

    if (step === STEP_OPTIONS) {
      setStep(STEP_TEST_CONNECTION);
      return;
    }

    setStep(STEP_OPTIONS);
  };

  const returnToOptionsStep = async () => {
    const result = await window.electronAPI.readServerConfig();
    setServerConfig(result);

    const recordsResult = await window.electronAPI.fetchDocbaseRecords(database);
    if (recordsResult.success) {
      setDocbaseRecords(recordsResult.records);
    }

    setStep(STEP_OPTIONS);
    setDocbaseForm((current) => ({ name: '', superuserName: '', superuserPassword: '', version: current.version, serverPort: '' }));
    setIsPrimary(false);
    setDocbaseValidationError('');
    setSelectedRemoveDocbase('');
    setRemoveDocbasePassword('');
    setConfiguration({ progress: 0, status: '', logs: [], error: '', failed: false });
  };

  if (!isLoaded) {
    return <ConfigureLoadingScreen onNext={handleLoaded} />;
  }

  const canContinueTestConnection = connectionResult?.success === true;
  const canStartAdd = docbaseForm.name.trim() && docbaseForm.superuserName.trim() && docbaseForm.superuserPassword && docbaseForm.serverPort.trim();
  const canStartRemove = selectedRemoveDocbase.trim().length > 0 && removeDocbasePassword.length > 0;
  const canConfigureLicensing = selectedLicensingDocbase.trim().length > 0 && lsPort.trim().length > 0;

  const stepTitles = {
    [STEP_OPTIONS]: 'Configure QueryGrid Server',
    [STEP_TEST_CONNECTION]: 'Database Server Connection',
    [STEP_DOCBASE_FORM]: 'Add Docbase',
    [STEP_REMOVE_SELECT]: 'Remove Docbase',
    [STEP_LICENSING_SELECT]: 'Configure Licensing Service',
    [STEP_PROGRESS]: 'Configuration',
  };

  return (
    <div className="welcome-license-container">
      <Sidebar />

      <div className="content">
        <div className="content-header">
          <h2>{stepTitles[step]}</h2>
        </div>

        <div className="content-body">
          {step === STEP_OPTIONS && (
            <ConfigureOptionsStep
              selectedOption={selectedOption}
              onSelectOption={setSelectedOption}
              docbases={serverConfig?.docbases || []}
            />
          )}
          {step === STEP_TEST_CONNECTION && (
            <DatabaseServerConnectionStep
              database={database}
              connectionResult={connectionResult}
              isTestingConnection={isTestingConnection}
              onDatabaseChange={updateDatabase}
              onTestConnection={handleTestConnection}
            />
          )}
          {step === STEP_DOCBASE_FORM && (
            <DocbaseDetailsStep
              docbase={docbaseForm}
              onDocbaseChange={updateDocbaseForm}
              isPrimary={isPrimary}
              onPrimaryChange={setIsPrimary}
              validationError={docbaseValidationError}
            />
          )}
          {step === STEP_REMOVE_SELECT && (
            <RemoveDocbaseStep
              docbases={docbaseRecords}
              selectedDocbase={selectedRemoveDocbase}
              onSelectDocbase={selectRemoveDocbase}
              docbaseSuperuserPassword={removeDocbasePassword}
              onDocbaseSuperuserPasswordChange={setRemoveDocbasePassword}
            />
          )}
          {step === STEP_LICENSING_SELECT && (
            <ConfigureLicensingServiceStep
              docbases={docbaseRecords}
              configuredDocbases={licensingConfiguredDocbases}
              serverInfo={qgServerInfo}
              selectedDocbase={selectedLicensingDocbase}
              onSelectDocbase={(docbaseName) => { setSelectedLicensingDocbase(docbaseName); setDocbaseValidationError(''); }}
              lsPort={lsPort}
              onLsPortChange={(value) => { setLsPort(value); setDocbaseValidationError(''); }}
              validationError={docbaseValidationError}
            />
          )}
          {step === STEP_PROGRESS && (
            <InstallationProgressStep
              {...configuration}
              introText={selectedOption === 'add'
                ? 'Adding docbase. This may take a few moments.'
                : selectedOption === 'remove'
                  ? 'Removing docbase. This may take a few moments.'
                  : 'Configuring Licensing Service. This may take a few moments.'}
              errorLabel="Configuration failed"
            />
          )}
          {step === STEP_PROGRESS && configuration.systemCredentials && (
            <section className="setup-summary">
              <h3>System administrator credentials</h3>
              <p>Admin Server and the Licensing Service use these credentials for the first sign-in to <strong>{docbaseForm.name}</strong>. Record them now; they are shown only once.</p>
              <p>Username: <code>{configuration.systemCredentials.username}</code></p>
              <p>Password: <code style={{ userSelect: 'all' }}>{configuration.systemCredentials.password}</code></p>
            </section>
          )}
        </div>

        <div className="content-footer">
          <button className="btn btn-secondary" onClick={() => setShowCancelConfirm(true)}>Cancel</button>
          <div className="button-group">
            {step !== STEP_PROGRESS && <button className="btn btn-secondary" onClick={handlePrevious}>Previous</button>}
            {step === STEP_OPTIONS && <button className="btn btn-primary" onClick={handleOptionsNext}>Next</button>}
            {step === STEP_TEST_CONNECTION && (
              <button className="btn btn-primary" onClick={handleTestConnectionNext} disabled={!canContinueTestConnection}>Next</button>
            )}
            {step === STEP_DOCBASE_FORM && (
              <button className="btn btn-primary" onClick={startConfiguration} disabled={!canStartAdd}>Configure</button>
            )}
            {step === STEP_REMOVE_SELECT && (
              <button className="btn btn-primary" onClick={startConfiguration} disabled={!canStartRemove}>Remove</button>
            )}
            {step === STEP_LICENSING_SELECT && (
              <button className="btn btn-primary" onClick={startConfiguration} disabled={!canConfigureLicensing}>Configure Licensing Service</button>
            )}
            {step === STEP_PROGRESS && !hasStartedConfiguration && (configuration.failed || configuration.error) && (
              <>
                <button className="btn btn-secondary" onClick={returnToOptionsStep}>Back</button>
                <button className="btn btn-primary" onClick={() => window.electronAPI.closeApp({ reason: 'Configuration failed and the installer was closed by the user.', level: 'WARN', logTarget: 'configure' })}>Close</button>
              </>
            )}
            {step === STEP_PROGRESS && configuration.progress === 100 && !configuration.failed && !configuration.error && (
              <>
                <button className="btn btn-secondary" onClick={returnToOptionsStep}>Next</button>
                <button className="btn btn-primary" onClick={() => window.electronAPI.closeApp({ reason: 'Configuration finished and the installer was closed by the user.', level: 'INFO', logTarget: 'configure' })}>Finish</button>
              </>
            )}
          </div>
        </div>
      </div>

      {showCancelConfirm && (
        <CancelConfirmDialog
          onConfirm={() => window.electronAPI.closeApp({ reason: 'Configuration Aborted due to user quitting the installer.', level: 'WARN', logTarget: 'configure' })}
          onDismiss={() => setShowCancelConfirm(false)}
        />
      )}
    </div>
  );
}
