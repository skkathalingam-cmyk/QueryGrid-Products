import React, { useEffect, useState } from 'react';
import SplashScreen from './screens/SplashScreen';
import WelcomeAndLicenseScreen from './screens/WelcomeAndLicenseScreen';
import HomeScreen from './screens/HomeScreen';
import InstallSetupScreen from './screens/InstallSetupScreen';
import ConfigureScreen from './screens/ConfigureScreen';
import UninstallScreen from './screens/UninstallScreen';
import CancelConfirmDialog from './components/CancelConfirmDialog';

export default function App() {
  const [currentScreen, setCurrentScreen] = useState('splash');
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [detectedVersion, setDetectedVersion] = useState('');

  useEffect(() => {
    return window.electronAPI.onRequestCloseConfirmation(() => {
      setShowCloseConfirm(true);
    });
  }, []);

  const handleSplashFinish = async () => {
    const serverConfig = await window.electronAPI.readServerConfig();
    setIsInstalled(serverConfig.found);
    setDetectedVersion(serverConfig.config?.SERVER_VERSION || '');
    setCurrentScreen(serverConfig.found ? 'home' : 'welcome-license');
  };

  const handleReturnHome = async () => {
    const serverConfig = await window.electronAPI.readServerConfig();
    setIsInstalled(serverConfig.found);
    setDetectedVersion(serverConfig.config?.SERVER_VERSION || '');
    setCurrentScreen('home');
  };

  return (
    <div className="app">
      {currentScreen === 'splash' && (
        <SplashScreen
          isPaused={showCloseConfirm}
          onFinish={handleSplashFinish}
        />
      )}
      {currentScreen === 'welcome-license' && (
        <WelcomeAndLicenseScreen onNext={() => setCurrentScreen('home')} />
      )}
      {currentScreen === 'home' && (
        <HomeScreen
          isInstalled={isInstalled}
          detectedVersion={detectedVersion}
          onNext={(operation) => setCurrentScreen(operation)}
          onPrevious={isInstalled ? undefined : () => setCurrentScreen('welcome-license')}
        />
      )}
      {currentScreen === 'install' && (
        <InstallSetupScreen onPrevious={handleReturnHome} />
      )}
      {currentScreen === 'configure' && (
        <ConfigureScreen onPrevious={handleReturnHome} />
      )}
      {currentScreen === 'uninstall' && (
        <UninstallScreen onPrevious={handleReturnHome} />
      )}
      {showCloseConfirm && (
        <CancelConfirmDialog
          onConfirm={() => window.electronAPI.closeApp()}
          onDismiss={() => setShowCloseConfirm(false)}
        />
      )}
    </div>
  );
}
