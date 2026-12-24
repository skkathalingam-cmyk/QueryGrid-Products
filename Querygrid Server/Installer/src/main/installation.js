const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const { app } = require('electron');
const extractZip = require('extract-zip');
const { writeInstallerLog, setActiveLogPath } = require('./logger');
const { setupDocbaseDatabase, dropMetadataDatabase, sendInstallationProgress, wait } = require('./database');
const { setInstallBase, getServerVersion, ensureQgServerInfoFile, getInstallLocationPointerPath, getQgServerInfoPath } = require('./configStore');
const { secureDirectory } = require('./fsSecurity');
const { CHECKSUM_MANIFEST_NAME, ADMIN_SETUP_FILE_NAMES, readChecksumManifest, verifySetupFile } = require('./bundleIntegrity');
const { createRollback, snapshotFile, restoreFile, findTopmostMissingDirectory, removeTreeExcept, listNewEntries } = require('./rollback');

const wait_utils = (duration) => new Promise((resolve) => setTimeout(resolve, duration));
const execFileAsync = promisify(execFile);

async function findFileRecursively(directory, fileName) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isFile() && entry.name.toLowerCase() === fileName.toLowerCase()) {
      return path.join(directory, entry.name);
    }
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const foundPath = await findFileRecursively(path.join(directory, entry.name), fileName);
      if (foundPath) return foundPath;
    }
  }
  return null;
}

async function waitForInstalledExecutable(executablePath) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      await fs.access(executablePath);
      return;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await wait_utils(1000);
  }
  throw new Error(`The application installer completed but did not create ${executablePath}.`);
}

async function moveDesktopShortcut(shortcutName, destinationDirectory, rollback) {
  const sourcePath = path.join(app.getPath('desktop'), shortcutName);
  const destinationPath = path.join(destinationDirectory, shortcutName);
  try {
    await fs.access(sourcePath);
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`Desktop shortcut ${shortcutName} was not found at ${sourcePath}.`);
    }
    throw error;
  }

  await fs.copyFile(sourcePath, destinationPath);
  await fs.rm(sourcePath);
  rollback?.add(`restored Desktop shortcut ${sourcePath}`, () => fs.copyFile(destinationPath, sourcePath));
  await writeInstallerLog('INFO', `Moved Desktop shortcut ${sourcePath} to ${destinationPath}.`);
  return destinationPath;
}

async function installAdminApplications(event, installDirectory, checksumManifest, rollback) {
  if (process.platform !== 'win32') {
    throw new Error('The bundled Admin Server setup applications can only be installed on Windows.');
  }

  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const applications = [
    {
      setupName: ADMIN_SETUP_FILE_NAMES[0],
      executablePath: path.join(localAppData, 'Programs', 'querygrid-admin-server', 'QueryGrid Admin Server.exe'),
      shortcutName: 'QueryGrid Admin Server.lnk',
    },
    {
      setupName: ADMIN_SETUP_FILE_NAMES[1],
      executablePath: path.join(localAppData, 'Programs', 'querygrid-admin-server-configurator', 'QueryGrid Admin Server Configurator.exe'),
      shortcutName: 'QueryGrid Admin Server Configurator.lnk',
    },
  ];

  for (const [index, application] of applications.entries()) {
    const setupPath = await findFileRecursively(installDirectory, application.setupName);
    if (!setupPath) {
      throw new Error(`${application.setupName} was not found in the extracted Admin Server bundle.`);
    }
    const checksum = await verifySetupFile(setupPath, application.setupName, checksumManifest);
    await writeInstallerLog('INFO', `Verified ${application.setupName} sha256 ${checksum}.`);
    await writeInstallerLog('INFO', `Installing ${application.setupName} silently from ${setupPath}.`);
    await execFileAsync(setupPath, ['/S'], { windowsHide: true });
    await waitForInstalledExecutable(application.executablePath);

    await moveDesktopShortcut(application.shortcutName, installDirectory, rollback);
    await fs.rm(setupPath, { force: true });
    await writeInstallerLog('INFO', `Deleted bundled setup executable ${setupPath}.`);
    sendInstallationProgress(
      event,
      65 + ((index + 1) * 5),
      'Installing Admin Server applications...',
      `Installed ${application.setupName} and created its shortcut.`,
    );
  }
}

async function moveInstallerShortcut(installRoot, rollback) {
  await moveDesktopShortcut('QueryGrid Server.lnk', installRoot, rollback);
}

function getChecksumManifestPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, CHECKSUM_MANIFEST_NAME)
    : path.join(app.getAppPath(), 'buildResources', CHECKSUM_MANIFEST_NAME);
}

async function findAdminServerBundle() {
  const executableDirectory = path.dirname(app.getPath('exe'));
  const launchDirectories = [...new Set([
    process.cwd(),
    executableDirectory,
    process.resourcesPath,
    ...(app.isPackaged ? [] : [app.getAppPath()]),
    app.getPath('desktop'),
    app.getPath('downloads'),
  ])];
  const candidateDirectories = [...launchDirectories];

  for (const directory of launchDirectories.slice(-2)) {
    try {
      const entries = await fs.readdir(directory, { withFileTypes: true });
      candidateDirectories.push(...entries
        .filter((entry) => entry.isDirectory())
        .map((entry) => path.join(directory, entry.name)));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  for (const directory of candidateDirectories) {
    const bundlePath = path.join(directory, 'adminserver_win.zip');
    try {
      await fs.access(bundlePath);
      return bundlePath;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  throw new Error(`adminserver_win.zip was not found beside the installer or in Desktop/Downloads folders. Checked: ${candidateDirectories.join(', ')}`);
}

async function copyAdminServerBundle(bundlePath, installDirectory, rollback) {
  const stagingDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'querygrid-admin-server-'));
  try {
    await extractZip(bundlePath, { dir: stagingDirectory });
    const extractedEntries = await fs.readdir(stagingDirectory);
    if (extractedEntries.length === 0) {
      throw new Error('adminserver_win.zip did not contain any files.');
    }
    // Only entries this copy adds are undone; files already present in the install directory are left alone.
    const newEntries = await listNewEntries(stagingDirectory, installDirectory);
    rollback?.add(`removed ${newEntries.length} Admin Server bundle entries copied to ${installDirectory}`, async () => {
      for (const entry of newEntries) {
        await fs.rm(entry, { recursive: true, force: true });
      }
    });
    await fs.cp(stagingDirectory, installDirectory, { recursive: true, force: true });
  } finally {
    await fs.rm(stagingDirectory, { recursive: true, force: true });
  }
}

async function installQueryGridServer(event, installationOptions) {
  const { serverPath, javaPath, database } = installationOptions;
  const installBase = serverPath || 'C:\\QueryGrid';
  const serverVersion = getServerVersion();
  const installRoot = path.join(installBase, 'product', serverVersion, 'server');
  const installDirectory = path.join(installRoot, 'install');
  const configDirectory = path.join(installRoot, 'config');
  const logDirectory = path.join(installRoot, 'logs');
  const configPath = path.join(configDirectory, 'querygrid_server.config.properties');
  const logPath = path.join(logDirectory, 'server_install.log');
  setActiveLogPath(logPath);
  const rollback = createRollback(writeInstallerLog);

  try {
    await writeInstallerLog('INFO', 'Starting QueryGrid Server installation.');
    const checksumManifest = await readChecksumManifest(getChecksumManifestPath());
    sendInstallationProgress(event, 10, 'Preparing installation directories...', 'Preparing QueryGrid Server installation.');
    await wait_utils(450);

    // Remembered so configure/uninstall/docbase operations target the same directory the user selected here.
    const pointerSnapshot = await snapshotFile(getInstallLocationPointerPath());
    rollback.add(`restored the install location pointer ${pointerSnapshot.filePath}`, () => restoreFile(pointerSnapshot));
    await setInstallBase(installBase);

    const installBaseExisted = await fs.readdir(installBase).then((entries) => entries.length > 0, () => false);
    // Only directories this run creates are removed on failure; the log directory is kept so the failure can be diagnosed.
    const createdDirectories = [];
    for (const directory of [installDirectory, configDirectory, logDirectory]) {
      const created = await findTopmostMissingDirectory(installBase, directory);
      if (created && !createdDirectories.includes(created)) createdDirectories.push(created);
    }
    rollback.add(`removed directories created by this installation (${createdDirectories.join(', ') || 'none'})`, async () => {
      for (const directory of createdDirectories) {
        await removeTreeExcept(directory, logDirectory);
      }
    });
    await fs.mkdir(installDirectory, { recursive: true });
    await fs.mkdir(configDirectory, { recursive: true });
    await fs.mkdir(logDirectory, { recursive: true });
    await writeInstallerLog('INFO', `Created installation directory: ${installDirectory}`);

    // Admins later run scripts, jars and java.exe from here, so ordinary users must not be able to modify them.
    // A pre-existing, non-empty folder may hold unrelated data, so only the product subtree is locked there.
    const securedDirectory = installBaseExisted ? path.join(installBase, 'product') : installBase;
    await secureDirectory(securedDirectory);
    await writeInstallerLog('INFO', `Restricted write access on ${securedDirectory} to Administrators, SYSTEM and the installing user.`);

    sendInstallationProgress(event, 35, 'Created the QueryGrid Server directories.', `Created server directory: ${installDirectory}`);
    await wait_utils(700);

    sendInstallationProgress(event, 60, 'Copying QueryGrid Admin Server...', 'Locating adminserver_win.zip beside the installer or in Desktop/Downloads folders.');
    const adminServerBundle = await findAdminServerBundle();
    await writeInstallerLog('INFO', `Extracting Admin Server bundle from ${adminServerBundle}.`);
    await copyAdminServerBundle(adminServerBundle, installDirectory, rollback);
    await writeInstallerLog('INFO', `Copied Admin Server bundle contents to ${installDirectory}.`);
    sendInstallationProgress(event, 65, 'Admin Server files copied.', `Copied bundle contents to ${installDirectory}.`);
    await installAdminApplications(event, installDirectory, checksumManifest, rollback);
    await moveInstallerShortcut(installRoot, rollback);
    sendInstallationProgress(event, 76, 'Installer shortcut moved.', `Moved the QueryGrid Server shortcut to ${installRoot}.`);

    await setupDocbaseDatabase(event, database, {
      onCreated: () => rollback.add('dropped the docbase_meta_info database created by this installation', () => dropMetadataDatabase(database)),
    });

    const config = [
      `SERVER_VERSION = ${serverVersion}`,
      `JAVA_PATH = ${javaPath}`,
      'DB_TYPE = mysql',
      `DB_HOST = ${database.host}`,
      `DB_PORT = ${database.port}`,
      '',
    ].join('\r\n');
    const configSnapshot = await snapshotFile(configPath);
    rollback.add(`restored ${configPath}`, () => restoreFile(configSnapshot));
    await fs.writeFile(configPath, config, 'utf8');
    await writeInstallerLog('INFO', `Wrote configuration file: ${configPath}`);
    const serverInfoSnapshot = await snapshotFile(getQgServerInfoPath());
    rollback.add(`restored ${serverInfoSnapshot.filePath}`, () => restoreFile(serverInfoSnapshot));
    const serverInfoPath = await ensureQgServerInfoFile();
    await writeInstallerLog('INFO', `Ensured docbase status file exists: ${serverInfoPath}`);

    sendInstallationProgress(event, 90, 'Writing installation configuration...', `Wrote configuration file: ${configPath}`);
    await wait_utils(450);

    await writeInstallerLog('INFO', `MySQL endpoint: ${database.host}:${database.port}; user: ${database.username}`);
    await writeInstallerLog('INFO', 'Installation completed successfully.');

    sendInstallationProgress(event, 100, 'Installation completed successfully.', `Saved installation log: ${logPath}`);
    rollback.clear();

    return {
      success: true,
      installDirectory,
      configPath,
      logPath,
    };
  } catch (error) {
    await writeInstallerLog('ERROR', `Installation failed: ${error.message}`);
    const rollbackFailures = await rollback.run();
    return { success: false, message: error.message, rolledBack: rollbackFailures.length === 0, logPath };
  }
}

module.exports = {
  installQueryGridServer,
};
