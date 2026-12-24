const { app, ipcMain } = require('electron');
const { writeConfiguratorLog } = require('./logger');
const { setAllowWindowClose } = require('./appState');
const { getRendererUrl } = require('./windowManager');

const LOG_LEVELS = new Set(['INFO', 'WARN', 'ERROR']);

let mainWindow;

function setMainWindow(window) {
  mainWindow = window;
}

// Only the configurator's own top-level page may call into the main process.
function assertTrustedSender(event) {
  const trusted = mainWindow
    && event.sender === mainWindow.webContents
    && event.senderFrame === mainWindow.webContents.mainFrame
    && event.senderFrame.url === getRendererUrl();
  if (!trusted) throw new Error('Untrusted IPC sender');
}

function handle(channel, listener) {
  ipcMain.handle(channel, async (event, ...args) => {
    assertTrustedSender(event);
    return listener(event, ...args);
  });
}

function registerIpcHandlers() {
  handle('app-version', () => app.getVersion());

  handle('log-configurator-event', async (_event, level, message) => {
    const safeLevel = LOG_LEVELS.has(level) ? level : 'INFO';
    await writeConfiguratorLog(safeLevel, String(message ?? ''));
  });

  handle('close-app', async (_event, details) => {
    const reason = details?.reason || 'Configurator Aborted due to user quitting the configurator.';
    const level = LOG_LEVELS.has(details?.level) ? details.level : 'WARN';
    await writeConfiguratorLog(level, reason);
    if (mainWindow) {
      setAllowWindowClose(true);
      mainWindow.close();
    }
  });
}

module.exports = {
  registerIpcHandlers,
  setMainWindow,
};
