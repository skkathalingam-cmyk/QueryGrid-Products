const { app, dialog, ipcMain } = require('electron');
const { writeConfiguratorLog } = require('./logger');
const { setAllowWindowClose } = require('./appState');
const { getRendererUrl } = require('./windowManager');
const { listClientDocbases, validateClientJar, configureClientServer } = require('./clientServerService');

const LOG_LEVELS = new Set(['INFO', 'WARN', 'ERROR']);

let mainWindow;
// The renderer never supplies a file path; only the jar the user picked in the native dialog is deployed.
let selectedClientJar = null;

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

  handle('list-client-docbases', async () => {
    try {
      return { success: true, ...(await listClientDocbases()) };
    } catch (error) {
      return { success: false, message: error.message, docbases: [] };
    }
  });

  handle('select-client-jar', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select the QueryGrid Client Server jar',
      properties: ['openFile'],
      filters: [{ name: 'Java archive', extensions: ['jar'] }],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { success: false, canceled: true };
    }
    try {
      await validateClientJar(result.filePaths[0]);
      selectedClientJar = result.filePaths[0];
      return { success: true, filePath: selectedClientJar };
    } catch (error) {
      selectedClientJar = null;
      return { success: false, message: error.message };
    }
  });

  handle('configure-client-server', async (_event, details) => {
    if (!selectedClientJar) {
      return { success: false, message: 'Select the QueryGrid Client Server jar first.' };
    }
    try {
      return await configureClientServer(
        { docbaseName: details?.docbaseName, clientPort: details?.clientPort, jarPath: selectedClientJar },
        { log: writeConfiguratorLog },
      );
    } catch (error) {
      return { success: false, message: error.message };
    }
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
