const { app, BrowserWindow } = require('electron');
const { createWindow } = require('./windowManager');
const { registerIpcHandlers, setMainWindow } = require('./ipcHandlers');
const { writeInstallerLog } = require('./logger');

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
  writeInstallerLog('ERROR', `Unexpected installer error: ${error.message}`);
});

process.on('unhandledRejection', (reason) => {
  const message = reason instanceof Error ? reason.message : String(reason);
  writeInstallerLog('ERROR', `Unhandled installer error: ${message}`);
});
