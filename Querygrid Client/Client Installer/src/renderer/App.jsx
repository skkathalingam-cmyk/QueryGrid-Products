import React, { useCallback, useEffect, useRef, useState } from 'react';
import CancelConfirmDialog from './components/CancelConfirmDialog';
import { INSTALL_STEPS, MANAGE_STEPS } from './components/Sidebar';
import { useI18n } from './i18n';
import SplashScreen from './screens/SplashScreen';
import WelcomeAndLicenseScreen from './screens/WelcomeAndLicenseScreen';
import LanguageScreen from './screens/LanguageScreen';
import DetectionScreen from './screens/DetectionScreen';
import InstallOverviewScreen from './screens/InstallOverviewScreen';
import DatabaseConnectionScreen from './screens/DatabaseConnectionScreen';
import DocbaseSelectionScreen from './screens/DocbaseSelectionScreen';
import ComponentSelectionScreen from './screens/ComponentSelectionScreen';
import InstallationScreen from './screens/InstallationScreen';
import CompletionScreen from './screens/CompletionScreen';
import ManageScreen from './screens/ManageScreen';

const DEFAULT_COMPONENTS = { pluginExtender: true, languagePacks: true };

// Flow: splash -> welcome -> language -> detection -> install (overview -> database -> docbases -> components ->
// installing -> finish) or manage (upgrade | uninstall) when the client is already installed.
export default function App() {
  const { language, setLanguage } = useI18n();
  const [screen, setScreen] = useState('splash');
  const [dialog, setDialog] = useState(null);
  const [detection, setDetection] = useState(null);
  const [credentials, setCredentials] = useState({ username: '', password: '' });
  const [connection, setConnection] = useState(null);
  const [inspection, setInspection] = useState(null);
  const [selectedDocbases, setSelectedDocbases] = useState([]);
  const [components, setComponents] = useState(DEFAULT_COMPONENTS);
  const [installRun, setInstallRun] = useState(0);
  const [installing, setInstalling] = useState(false);
  const [result, setResult] = useState(null);
  const [manageAction, setManageAction] = useState('upgrade');

  const screenRef = useRef(screen);
  const installingRef = useRef(installing);
  screenRef.current = screen;
  installingRef.current = installing;

  const openCloseDialog = useCallback(() => {
    if (installingRef.current) {
      setDialog('busy');
    } else {
      setDialog(screenRef.current === 'finish' ? 'finished' : 'exit');
    }
  }, []);

  useEffect(() => window.electronAPI.onRequestCloseConfirmation(openCloseDialog), [openCloseDialog]);

  const handleSplashFinish = useCallback(() => setScreen('welcome'), []);

  const closeInstaller = () => {
    const finished = screenRef.current === 'finish';
    window.electronAPI.closeApp(finished
      ? { reason: 'Installer closed after a successful installation.', level: 'INFO' }
      : undefined);
  };

  // A new superuser login invalidates everything that was read with the previous one.
  const handleConnectionChange = (nextCredentials, nextConnection) => {
    setCredentials(nextCredentials);
    setConnection(nextConnection);
    setInspection(null);
    setSelectedDocbases([]);
  };

  const startInstallation = () => {
    setResult(null);
    setInstallRun((run) => run + 1);
    setScreen('installing');
  };

  const steps = screen === 'manage' || (screen !== 'splash' && detection?.installed && ['welcome', 'language', 'detection'].includes(screen))
    ? MANAGE_STEPS
    : INSTALL_STEPS;
  const common = { steps, onCancel: openCloseDialog };

  const renderScreen = () => {
    switch (screen) {
      case 'splash':
        return <SplashScreen isPaused={dialog !== null} onFinish={handleSplashFinish} />;
      case 'welcome':
        return <WelcomeAndLicenseScreen {...common} onNext={() => setScreen('language')} />;
      case 'language':
        return (
          <LanguageScreen
            {...common}
            language={language}
            onLanguageChange={(code) => {
              setLanguage(code);
              window.electronAPI.logInstallerEvent('INFO', `Interface language selected: ${code}.`);
            }}
            onPrevious={() => setScreen('welcome')}
            onNext={() => setScreen('detection')}
          />
        );
      case 'detection':
        return (
          <DetectionScreen
            {...common}
            detection={detection}
            onDetected={setDetection}
            onPrevious={() => setScreen('language')}
            onInstall={() => setScreen('overview')}
            onManage={(action) => {
              setManageAction(action);
              setScreen('manage');
            }}
          />
        );
      case 'overview':
        return (
          <InstallOverviewScreen
            {...common}
            detection={detection}
            onPrevious={() => setScreen('detection')}
            onNext={() => setScreen('database')}
          />
        );
      case 'database':
        return (
          <DatabaseConnectionScreen
            {...common}
            server={detection.server}
            credentials={credentials}
            connection={connection}
            onConnectionChange={handleConnectionChange}
            onPrevious={() => setScreen('overview')}
            onNext={() => setScreen('docbases')}
          />
        );
      case 'docbases':
        return (
          <DocbaseSelectionScreen
            {...common}
            server={detection.server}
            credentials={credentials}
            inspection={inspection}
            onInspection={(nextInspection) => {
              setInspection(nextInspection);
              setSelectedDocbases(nextInspection.success
                ? nextInspection.docbases.filter((docbase) => docbase.available).map((docbase) => docbase.name)
                : []);
            }}
            selected={selectedDocbases}
            onSelectedChange={setSelectedDocbases}
            onPrevious={() => setScreen('database')}
            onNext={() => setScreen('components')}
          />
        );
      case 'components':
        return (
          <ComponentSelectionScreen
            {...common}
            components={components}
            onComponentsChange={setComponents}
            onPrevious={() => setScreen('docbases')}
            onNext={startInstallation}
          />
        );
      case 'installing':
        return (
          <InstallationScreen
            {...common}
            key={installRun}
            options={{ docbases: selectedDocbases, components, language }}
            credentials={credentials}
            onRunningChange={setInstalling}
            onComplete={setResult}
            onPrevious={() => setScreen('components')}
            onNext={() => setScreen('finish')}
            result={result}
          />
        );
      case 'finish':
        return <CompletionScreen {...common} result={result} onClose={closeInstaller} />;
      case 'manage':
        return <ManageScreen {...common} action={manageAction} onPrevious={() => setScreen('detection')} />;
      default:
        return null;
    }
  };

  return (
    <div className="app">
      {renderScreen()}
      {dialog && (
        <CancelConfirmDialog
          variant={dialog}
          onConfirm={closeInstaller}
          onDismiss={() => setDialog(null)}
        />
      )}
    </div>
  );
}
