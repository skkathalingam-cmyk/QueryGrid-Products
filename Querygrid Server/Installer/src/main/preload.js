const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  closeApp: (details) => ipcRenderer.invoke('close-app', details),
  selectFolder: () => ipcRenderer.invoke('select-folder'),
  logInstallerEvent: (level, message) => ipcRenderer.invoke('log-installer-event', level, message),
  testMySqlConnection: (connectionOptions) => ipcRenderer.invoke('test-mysql-connection', connectionOptions),
  installQueryGridServer: (installationOptions) => ipcRenderer.invoke('install-querygrid-server', installationOptions),
  onInstallationProgress: (callback) => {
    ipcRenderer.on('installation-progress', (_event, update) => callback(update));
    return () => ipcRenderer.removeAllListeners('installation-progress');
  },
  onRequestCloseConfirmation: (callback) => {
    ipcRenderer.on('request-close-confirmation', callback);
    return () => ipcRenderer.removeListener('request-close-confirmation', callback);
  },
  logConfigureEvent: (level, message) => ipcRenderer.invoke('log-configure-event', level, message),
  readServerConfig: () => ipcRenderer.invoke('read-server-config'),
  getServerBundleVersion: () => ipcRenderer.invoke('get-server-bundle-version'),
  getLicensingConfiguredDocbases: () => ipcRenderer.invoke('get-licensing-configured-docbases'),
  getUsedDocbasePorts: () => ipcRenderer.invoke('get-used-docbase-ports'),
  readQgServerInfo: () => ipcRenderer.invoke('read-qg-server-info'),
  testDatabaseServerConnection: (connectionOptions) => ipcRenderer.invoke('test-database-server-connection', connectionOptions),
  fetchDocbaseRecords: (connectionOptions) => ipcRenderer.invoke('fetch-docbase-records', connectionOptions),
  addDocbase: (params) => ipcRenderer.invoke('add-docbase', params),
  removeDocbase: (params) => ipcRenderer.invoke('remove-docbase', params),
  configureLicensingService: (params) => ipcRenderer.invoke('configure-licensing-service', params),
  onConfigurationProgress: (callback) => {
    ipcRenderer.on('configuration-progress', (_event, update) => callback(update));
    return () => ipcRenderer.removeAllListeners('configuration-progress');
  },
  logUninstallEvent: (level, message) => ipcRenderer.invoke('log-uninstall-event', level, message),
  testUninstallConnection: (connectionOptions) => ipcRenderer.invoke('test-uninstall-connection', connectionOptions),
  uninstallQueryGridServer: (database, removeCompanionApplications) => ipcRenderer.invoke('uninstall-querygrid-server', database, removeCompanionApplications),
  onUninstallationProgress: (callback) => {
    ipcRenderer.on('uninstallation-progress', (_event, update) => callback(update));
    return () => ipcRenderer.removeAllListeners('uninstallation-progress');
  },
});
