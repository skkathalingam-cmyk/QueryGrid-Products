const fs = require('fs/promises');
const path = require('path');

// Kept outside any install directory so it exists before installation and survives uninstall.
const LOG_DIRECTORY = 'C:\\logs';

let activeLogPath;

function getDefaultLogPath() {
  return path.join(LOG_DIRECTORY, 'client_installer.log');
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

function setActiveLogPath(logPath) {
  activeLogPath = logPath;
}

module.exports = {
  writeInstallerLog,
  getDefaultLogPath,
  setActiveLogPath,
};
