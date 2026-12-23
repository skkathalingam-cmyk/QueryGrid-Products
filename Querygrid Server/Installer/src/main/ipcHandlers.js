const { dialog, ipcMain } = require('electron');
const { writeInstallerLog, writeConfigureLog, writeUninstallLog, writeGeneralLog, setActiveConfigureLogPath, getDefaultConfigureLogPath } = require('./logger');
const { testMySQLConnection } = require('./database');
const { installQueryGridServer } = require('./installation');
const { setAllowWindowClose } = require('./appState');
const { readServerConfig, readQgServerInfo, getServerVersion, getLicensingConfiguredDocbases, getUsedDocbasePorts } = require('./configStore');
const {
  testDatabaseServerConnection,
  fetchDocbaseRecords,
  createDocbase,
  removeDocbase,
  configureLicensingService,
  sendConfigurationProgress,
} = require('./docbaseService');
const { testUninstallConnection, uninstallQueryGridServer, getConfiguredPortProcesses, stopConfiguredPortProcesses } = require('./uninstallService');

let mainWindow;

function setMainWindow(window) {
  mainWindow = window;
}

// Terminal progress event so the renderer shows a finished-with-error state instead of a bar stuck below 100%.
function sendFailureProgress(event, channel, status, log) {
  event.sender.send(channel, { progress: 100, status, log, failed: true });
}

function registerIpcHandlers() {
  ipcMain.handle('close-app', async (_event, details) => {
    const isCompletedExit = typeof details === 'string';
    const reason = isCompletedExit
      ? details
      : details?.reason || 'Installer Aborted due to user quitting the installer.';
    const level = isCompletedExit ? 'INFO' : details?.level || 'WARN';
    const logTarget = isCompletedExit ? 'install' : details?.logTarget || 'general';
    const writeCloseLog = logTarget === 'configure'
      ? writeConfigureLog
      : logTarget === 'uninstall'
        ? writeUninstallLog
        : logTarget === 'install'
          ? writeInstallerLog
          : writeGeneralLog;

    await writeCloseLog(level, reason);
    if (mainWindow) {
      setAllowWindowClose(true);
      mainWindow.close();
    }
  });

  ipcMain.handle('select-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'createDirectory'],
    });

    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle('log-installer-event', async (_event, level, message) => {
    await writeInstallerLog(level, message);
  });

  ipcMain.handle('test-mysql-connection', async (_event, connectionOptions) => {
    const { host, port, username, password } = connectionOptions;
    return await testMySQLConnection(host, port, username, password);
  });

  ipcMain.handle('install-querygrid-server', async (event, installationOptions) => {
    const result = await installQueryGridServer(event, installationOptions);
    if (!result.success) {
      sendFailureProgress(event, 'installation-progress', 'Installation failed.', result.rolledBack
        ? 'Changes made by this installation were rolled back.'
        : `Some changes could not be rolled back; see ${result.logPath || 'the installation log'}.`);
    }
    return result;
  });

  ipcMain.handle('log-configure-event', async (_event, level, message) => {
    setActiveConfigureLogPath(getDefaultConfigureLogPath());
    await writeConfigureLog(level, message);
  });

  ipcMain.handle('read-server-config', async () => {
    setActiveConfigureLogPath(getDefaultConfigureLogPath());
    return await readServerConfig();
  });

  ipcMain.handle('get-server-bundle-version', async () => {
    return getServerVersion();
  });

  ipcMain.handle('get-licensing-configured-docbases', async () => {
    return getLicensingConfiguredDocbases();
  });

  ipcMain.handle('get-used-docbase-ports', async () => {
    return getUsedDocbasePorts();
  });

  ipcMain.handle('read-qg-server-info', async () => {
    return readQgServerInfo();
  });

  ipcMain.handle('test-database-server-connection', async (_event, connectionOptions) => {
    const { host, port, username, password } = connectionOptions;
    return await testDatabaseServerConnection(host, port, username, password);
  });

  ipcMain.handle('fetch-docbase-records', async (_event, connectionOptions) => {
    const { host, port, username, password } = connectionOptions;
    try {
      const records = await fetchDocbaseRecords(host, port, username, password);
      return { success: true, records };
    } catch (error) {
      await writeConfigureLog('ERROR', `Unable to fetch docbase records: ${error.message}`);
      return { success: false, message: error.message };
    }
  });

  ipcMain.handle('add-docbase', async (event, params) => {
    try {
      const conflict = (await getUsedDocbasePorts()).find((entry) => entry.port === Number(params.serverPort));
      if (conflict) {
        throw new Error(`Port ${params.serverPort} is already used by docbase ${conflict.docbaseName} (${conflict.kind} port).`);
      }
      const { systemCredentials } = await createDocbase(event, params);
      sendConfigurationProgress(event, 100, 'Docbase configuration completed successfully.', `Docbase ${params.docbaseName} is ready.`);
      return { success: true, systemCredentials };
    } catch (error) {
      sendFailureProgress(event, 'configuration-progress', 'Docbase configuration failed.', error.message);
      return { success: false, message: error.message };
    }
  });

  ipcMain.handle('remove-docbase', async (event, params) => {
    try {
      await removeDocbase(event, params);
      sendConfigurationProgress(event, 100, 'Docbase removal completed successfully.', `Docbase ${params.docbaseName} has been removed.`);
      return { success: true };
    } catch (error) {
      sendFailureProgress(event, 'configuration-progress', 'Docbase removal failed.', error.message);
      return { success: false, message: error.message };
    }
  });

  ipcMain.handle('configure-licensing-service', async (event, params) => {
    try {
      await configureLicensingService(event, params);
      sendConfigurationProgress(event, 100, 'Licensing Service configured successfully.', `Licensing Service is configured for ${params.docbaseName}.`);
      return { success: true };
    } catch (error) {
      sendFailureProgress(event, 'configuration-progress', 'Licensing Service configuration failed.', error.message);
      return { success: false, message: error.message };
    }
  });

  ipcMain.handle('log-uninstall-event', async (_event, level, message) => {
    await writeUninstallLog(level, message);
  });

  ipcMain.handle('test-uninstall-connection', async (_event, connectionOptions) => {
    const { host, port, username, password } = connectionOptions;
    return await testUninstallConnection(host, port, username, password);
  });

  ipcMain.handle('uninstall-querygrid-server', async (event, database, removeCompanionApplications) => {
    try {
      const runningProcesses = await getConfiguredPortProcesses();
      if (runningProcesses.length > 0) {
        const details = runningProcesses
          .map(({ processName, port, pid }) => `${processName} on port ${port} (PID ${pid})`)
          .join('\n');
        const { response } = await dialog.showMessageBox(mainWindow, {
          type: 'warning',
          title: 'Applications Using QueryGrid Ports',
          message: 'Applications are running on ports configured for QueryGrid Server.',
          detail: `${details}\n\nStop these applications and continue uninstalling?`,
          buttons: ['Stop Applications and Continue', 'Cancel Uninstall'],
          defaultId: 1,
          cancelId: 1,
        });
        if (response !== 0) {
          await writeUninstallLog('INFO', 'User canceled uninstallation after being asked to stop applications on configured ports.');
          return { success: false, cancelled: true };
        }

        await writeUninstallLog('WARN', `Stopping applications using configured ports: ${details.replace(/\n/g, '; ')}.`);
        await stopConfiguredPortProcesses();
      }
      const result = await uninstallQueryGridServer(event, database, removeCompanionApplications);
      if (!result.success && !result.cancelled) {
        sendFailureProgress(event, 'uninstallation-progress', 'Uninstallation failed.', result.message);
      }
      return result;
    } catch (error) {
      await writeUninstallLog('ERROR', `Could not prepare applications on configured ports for uninstallation: ${error.message}`);
      sendFailureProgress(event, 'uninstallation-progress', 'Uninstallation failed.', error.message);
      return { success: false, message: error.message };
    }
  });
}

module.exports = {
  registerIpcHandlers,
  setMainWindow,
};
