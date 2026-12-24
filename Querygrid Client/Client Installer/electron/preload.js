const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getAppVersion: () => ipcRenderer.invoke('app-version'),
  logInstallerEvent: (level, message) => ipcRenderer.invoke('log-installer-event', level, message),
  closeApp: (details) => ipcRenderer.invoke('close-app', details),
  onRequestCloseConfirmation: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('request-close-confirmation', listener);
    return () => ipcRenderer.removeListener('request-close-confirmation', listener);
  },
});
