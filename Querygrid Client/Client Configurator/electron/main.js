const { app, BrowserWindow } = require('electron');
const { createWindow } = require('./windowManager');
const { registerIpcHandlers, setMainWindow } = require('./ipcHandlers');
const { writeConfiguratorLog } = require('./logger');

app.whenReady().then(() => {
  setMainWindow(createWindow());
  registerIpcHandlers();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    setMainWindow(createWindow());
  }
});

process.on('uncaughtException', (error) => {
  writeConfiguratorLog('ERROR', `Unexpected configurator error: ${error.message}`);
});

process.on('unhandledRejection', (reason) => {
  const message = reason instanceof Error ? reason.message : String(reason);
  writeConfiguratorLog('ERROR', `Unhandled configurator error: ${message}`);
});
