import React, { useCallback, useEffect, useState } from 'react';
import ExitConfirmDialog from './components/ExitConfirmDialog';
import SplashScreen from './screens/SplashScreen';
import HomeScreen from './screens/HomeScreen';
import DatabaseConnectionScreen from './screens/DatabaseConnectionScreen';
import ConfiguratorScreen from './screens/ConfiguratorScreen';

// Screen flow: splash -> welcome -> database connection -> configure.
export default function App() {
  const [screen, setScreen] = useState('splash');
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  useEffect(() => window.electronAPI.onRequestCloseConfirmation(() => setShowExitConfirm(true)), []);

  const handleSplashFinish = useCallback(() => setScreen('welcome'), []);

  const renderScreen = () => {
    switch (screen) {
      case 'splash':
        return <SplashScreen isPaused={showExitConfirm} onFinish={handleSplashFinish} />;
      case 'welcome':
        return <HomeScreen onConfigure={() => setScreen('connection')} />;
      case 'connection':
        return <DatabaseConnectionScreen onPrevious={() => setScreen('welcome')} onNext={() => setScreen('configure')} />;
      case 'configure':
        return <ConfiguratorScreen onPrevious={() => setScreen('connection')} />;
      default:
        return null;
    }
  };

  return (
    <div className="app">
      {renderScreen()}
      {showExitConfirm && (
        <ExitConfirmDialog
          onConfirm={() => window.electronAPI.closeApp()}
          onDismiss={() => setShowExitConfirm(false)}
        />
      )}
    </div>
  );
}
