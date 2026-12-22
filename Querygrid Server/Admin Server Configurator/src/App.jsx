import { useEffect, useState } from 'react';
import SplashScreen from './screens/SplashScreen';
import HomeScreen from './screens/HomeScreen';
import DatabaseConnectionScreen from './screens/DatabaseConnectionScreen';
import ConfiguratorScreen from './screens/ConfiguratorScreen';
import ExitConfirmDialog from './components/ExitConfirmDialog';

export default function App() {
  const [currentScreen, setCurrentScreen] = useState('splash');
  const [credentials, setCredentials] = useState(null);
  const [showExitConfirmation, setShowExitConfirmation] = useState(false);

  useEffect(() => window.electronAPI.onRequestCloseConfirmation(() => {
    setShowExitConfirmation(true);
  }), []);

  return (
    <div className="app">
      {currentScreen === 'splash' && (
        <SplashScreen onFinish={() => setCurrentScreen('welcome')} />
      )}
      {currentScreen === 'welcome' && <HomeScreen onConfigure={() => setCurrentScreen('connection')} />}
      {currentScreen === 'connection' && (
        <DatabaseConnectionScreen
          onPrevious={() => setCurrentScreen('welcome')}
          onNext={(verifiedCredentials) => {
            setCredentials(verifiedCredentials);
            setCurrentScreen('configure');
          }}
        />
      )}
      {currentScreen === 'configure' && <ConfiguratorScreen credentials={credentials} onPrevious={() => setCurrentScreen('connection')} />}
      {showExitConfirmation && (
        <ExitConfirmDialog
          onConfirm={() => window.electronAPI.closeApp(true)}
          onDismiss={() => setShowExitConfirmation(false)}
        />
      )}
    </div>
  );
}
