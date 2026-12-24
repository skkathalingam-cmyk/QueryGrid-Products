const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getAppVersion: () => ipcRenderer.invoke('app-version'),
  logConfiguratorEvent: (level, message) => ipcRenderer.invoke('log-configurator-event', level, message),
  closeApp: (details) => ipcRenderer.invoke('close-app', details),
  listClientDocbases: () => ipcRenderer.invoke('list-client-docbases'),
  selectClientJar: () => ipcRenderer.invoke('select-client-jar'),
  configureClientServer: (details) => ipcRenderer.invoke('configure-client-server', details),
  onRequestCloseConfirmation: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('request-close-confirmation', listener);
    return () => ipcRenderer.removeListener('request-close-confirmation', listener);
  },
});
