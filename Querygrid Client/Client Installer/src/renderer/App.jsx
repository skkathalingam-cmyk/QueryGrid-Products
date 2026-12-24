import React, { useCallback, useEffect, useState } from 'react';
import CancelConfirmDialog from './components/CancelConfirmDialog';
import SplashScreen from './screens/SplashScreen';
import WelcomeAndLicenseScreen from './screens/WelcomeAndLicenseScreen';
import HomeScreen from './screens/HomeScreen';
import InstallSetupScreen from './screens/InstallSetupScreen';
import UninstallScreen from './screens/UninstallScreen';

// Screen flow: splash -> welcome-license -> home -> (install | uninstall).
export default function App() {
  const [screen, setScreen] = useState('splash');
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  useEffect(() => window.electronAPI.onRequestCloseConfirmation(() => setShowCloseConfirm(true)), []);

  const handleSplashFinish = useCallback(() => setScreen('welcome-license'), []);

  const handleOperationSelected = (operation) => {
    setScreen(operation === 'uninstall' ? 'uninstall' : 'install-setup');
  };

  const renderScreen = () => {
    switch (screen) {
      case 'splash':
        return <SplashScreen isPaused={showCloseConfirm} onFinish={handleSplashFinish} />;
      case 'welcome-license':
        return <WelcomeAndLicenseScreen onNext={() => setScreen('home')} />;
      case 'home':
        return <HomeScreen onNext={handleOperationSelected} onPrevious={() => setScreen('welcome-license')} />;
      case 'install-setup':
        return <InstallSetupScreen onPrevious={() => setScreen('home')} />;
      case 'uninstall':
        return <UninstallScreen onPrevious={() => setScreen('home')} />;
      default:
        return null;
    }
  };

  return (
    <div className="app">
      {renderScreen()}
      {showCloseConfirm && (
        <CancelConfirmDialog
          onConfirm={() => window.electronAPI.closeApp()}
          onDismiss={() => setShowCloseConfirm(false)}
        />
      )}
    </div>
  );
}
