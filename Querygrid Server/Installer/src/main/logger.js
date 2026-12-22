const fs = require('fs/promises');
const path = require('path');

let activeLogPath;
let activeConfigureLogPath;

// Used before the actual installation starts (e.g. confirming steps), so the product/{version}
// folder isn't created under the install directory until installation actually begins.
function getDefaultLogPath() {
  return path.join('C:\\logs', 'server_install.log');
}

function getDefaultConfigureLogPath() {
  const { getInstallRoot } = require('./configStore');
  return path.join(getInstallRoot(), 'logs', 'server_configure.log');
}

// Kept outside the product/{version} folder so it survives the directory being removed.
function getDefaultUninstallLogPath() {
  return path.join('C:\\logs', 'server_uninstall.log');
}

// Used for app-level close events that happen before any install directory exists,
// so closing the app never recreates the product folder.
function getDefaultGeneralLogPath() {
  return path.join('C:\\logs', 'server_installer.log');
}

async function writeLogToFile(logPath, level, message) {
  const timestamp = new Date().toISOString();

  try {
    await fs.mkdir(path.dirname(logPath), { recursive: true });
    await fs.appendFile(logPath, `[${timestamp}] [${level}] ${message}\r\n`, 'utf8');
  } catch (error) {
    console.error(`Unable to write log: ${error.message}`);
  }
}

async function writeInstallerLog(level, message) {
  await writeLogToFile(activeLogPath || getDefaultLogPath(), level, message);
}

async function writeConfigureLog(level, message) {
  await writeLogToFile(activeConfigureLogPath || getDefaultConfigureLogPath(), level, message);
}

async function writeUninstallLog(level, message) {
  await writeLogToFile(getDefaultUninstallLogPath(), level, message);
}

async function writeGeneralLog(level, message) {
  await writeLogToFile(getDefaultGeneralLogPath(), level, message);
}

function setActiveLogPath(logPath) {
  activeLogPath = logPath;
}

function setActiveConfigureLogPath(logPath) {
  activeConfigureLogPath = logPath;
}

module.exports = {
  writeInstallerLog,
  writeConfigureLog,
  writeUninstallLog,
  writeGeneralLog,
  getDefaultLogPath,
  getDefaultConfigureLogPath,
  getDefaultUninstallLogPath,
  getDefaultGeneralLogPath,
  setActiveLogPath,
  setActiveConfigureLogPath,
};
