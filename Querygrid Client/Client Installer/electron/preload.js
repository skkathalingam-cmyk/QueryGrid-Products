const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getAppVersion: () => ipcRenderer.invoke('app-version'),
  logInstallerEvent: (level, message) => ipcRenderer.invoke('log-installer-event', level, message),
  detectInstallation: () => ipcRenderer.invoke('detect-installation'),
  testDatabaseConnection: (credentials) => ipcRenderer.invoke('test-database-connection', credentials),
  inspectDocbases: (credentials) => ipcRenderer.invoke('inspect-docbases', credentials),
  installQueryGridClient: (options, credentials) => ipcRenderer.invoke('install-querygrid-client', options, credentials),
  saveInstallLog: (content) => ipcRenderer.invoke('save-install-log', content),
  openInstallFolder: () => ipcRenderer.invoke('open-install-folder'),
  closeApp: (details) => ipcRenderer.invoke('close-app', details),
  onInstallationProgress: (callback) => {
    const listener = (_event, update) => callback(update);
    ipcRenderer.on('installation-progress', listener);
    return () => ipcRenderer.removeListener('installation-progress', listener);
  },
  onRequestCloseConfirmation: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('request-close-confirmation', listener);
    return () => ipcRenderer.removeListener('request-close-confirmation', listener);
  },
});
