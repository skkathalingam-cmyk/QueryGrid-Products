const fs = require('fs/promises');
const { app, dialog, ipcMain, shell } = require('electron');
const { writeInstallerLog } = require('./logger');
const { setAllowWindowClose } = require('./appState');
const { getRendererUrl } = require('./windowManager');
const { detectInstallation } = require('./detection');
const { testDatabaseConnection, inspectDocbases } = require('./database');
const { installQueryGridClient } = require('./installation');
const { getClientRoot } = require('./configStore');

const LOG_LEVELS = new Set(['INFO', 'WARN', 'ERROR']);

let mainWindow;
let isInstalling = false;

function setMainWindow(window) {
  mainWindow = window;
}

// Only the installer's own top-level page may call into the main process.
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

  handle('log-installer-event', async (_event, level, message) => {
    const safeLevel = LOG_LEVELS.has(level) ? level : 'INFO';
    await writeInstallerLog(safeLevel, String(message ?? ''));
  });

  handle('detect-installation', async () => {
    const detection = await detectInstallation();
    await writeInstallerLog('INFO', `Detection: client ${detection.installed ? 'installed' : 'not installed'} at ${detection.clientRoot}; server configuration ${detection.server.found ? 'found' : 'missing'} at ${detection.server.configPath}.`);
    return detection;
  });

  handle('test-database-connection', (_event, credentials) => testDatabaseConnection(credentials));

  handle('inspect-docbases', (_event, credentials) => inspectDocbases(credentials));

  handle('install-querygrid-client', async (event, options, credentials) => {
    if (isInstalling) {
      return { success: false, message: 'An installation is already running.' };
    }
    isInstalling = true;
    try {
      return await installQueryGridClient(event, options, credentials);
    } finally {
      isInstalling = false;
    }
  });

  handle('save-install-log', async (_event, content) => {
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: 'querygrid_client_install_log.txt',
      filters: [{ name: 'Text files', extensions: ['txt', 'log'] }],
    });
    if (result.canceled || !result.filePath) return { saved: false };
    await fs.writeFile(result.filePath, String(content ?? ''), 'utf8');
    await writeInstallerLog('INFO', `Saved the installation log to ${result.filePath}.`);
    return { saved: true, filePath: result.filePath };
  });

  handle('open-install-folder', async () => {
    const error = await shell.openPath(getClientRoot());
    return { success: !error, message: error };
  });

  handle('close-app', async (_event, details) => {
    const reason = details?.reason || 'Installer Aborted due to user quitting the installer.';
    const level = LOG_LEVELS.has(details?.level) ? details.level : 'WARN';
    await writeInstallerLog(level, reason);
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
