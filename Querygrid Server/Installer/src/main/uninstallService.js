const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const mysql = require('mysql2/promise');
const { execFile } = require('child_process');
const { promisify } = require('util');
const { writeUninstallLog, setActiveLogPath, setActiveConfigureLogPath } = require('./logger');
const { getInstallBase, getServerVersion, readQgServerInfo, collectUsedPorts } = require('./configStore');
const { assertQueryGridInstallBase } = require('./fsSecurity');
const { testDatabaseServerConnection } = require('./docbaseService');
const { isValidDocbaseIdentifier } = require('./docbaseBundle');

const wait = (duration) => new Promise((resolve) => setTimeout(resolve, duration));
const execFileAsync = promisify(execFile);

function sendUninstallProgress(event, progress, status, log) {
  event.sender.send('uninstallation-progress', { progress, status, log });
}

async function testUninstallConnection(host, port, username, password) {
  return testDatabaseServerConnection(host, port, username, password, writeUninstallLog);
}

async function getConfiguredPortProcesses() {
  const serverInfo = await readQgServerInfo();
  const configuredPorts = new Set(collectUsedPorts(serverInfo)
    .map((entry) => entry.port)
    .filter((port) => port <= 65535));
  if (configuredPorts.size === 0) {
    return [];
  }

  const listeners = [];
  if (process.platform === 'win32') {
    const { stdout } = await execFileAsync('netstat.exe', ['-ano', '-p', 'tcp']);
    for (const line of stdout.split(/\r?\n/)) {
      const columns = line.trim().split(/\s+/);
      if (columns.length < 5 || columns[0].toUpperCase() !== 'TCP' || columns[3].toUpperCase() !== 'LISTENING') {
        continue;
      }
      const port = Number(columns[1].slice(columns[1].lastIndexOf(':') + 1));
      const pid = Number(columns[4]);
      if (configuredPorts.has(port) && Number.isInteger(pid) && pid > 0) {
        listeners.push({ port, pid });
      }
    }
  } else {
    for (const port of configuredPorts) {
      let stdout;
      try {
        ({ stdout } = await execFileAsync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t']));
      } catch (error) {
        if (error.code === 1) {
          continue;
        }
        throw error;
      }
      for (const value of stdout.split(/\s+/)) {
        const pid = Number(value);
        if (Number.isInteger(pid) && pid > 0) {
          listeners.push({ port, pid });
        }
      }
    }
  }

  const uniqueListeners = [...new Map(listeners.map((listener) => [`${listener.port}:${listener.pid}`, listener])).values()];
  return Promise.all(uniqueListeners.map(async ({ port, pid }) => {
    let processName = `PID ${pid}`;
    try {
      const { stdout } = process.platform === 'win32'
        ? await execFileAsync('tasklist.exe', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'])
        : await execFileAsync('ps', ['-p', String(pid), '-o', 'comm=']);
      processName = process.platform === 'win32'
        ? (stdout.match(/^"([^"]+)"/m)?.[1] || processName)
        : (stdout.trim() || processName);
    } catch (error) {
      if (error.code !== 'ESRCH' && error.code !== 1) {
        throw error;
      }
    }
    return { port, pid, processName };
  }));
}

async function stopConfiguredPortProcesses() {
  const listeners = await getConfiguredPortProcesses();
  const processIds = [...new Set(listeners.map(({ pid }) => pid))];

  for (const pid of processIds) {
    if (process.platform === 'win32') {
      try {
        await execFileAsync('taskkill.exe', ['/PID', String(pid), '/T', '/F']);
      } catch (error) {
        const remaining = await getConfiguredPortProcesses();
        if (remaining.some((listener) => listener.pid === pid)) {
          throw new Error(`Could not stop process ${pid}: ${error.message}`);
        }
      }
    } else {
      try {
        process.kill(pid, 'SIGTERM');
      } catch (error) {
        if (error.code !== 'ESRCH') {
          throw error;
        }
      }
    }
  }

  await wait(750);
  let remaining = await getConfiguredPortProcesses();
  if (process.platform !== 'win32' && remaining.length > 0) {
    for (const pid of new Set(remaining.map((listener) => listener.pid))) {
      try {
        process.kill(pid, 'SIGKILL');
      } catch (error) {
        if (error.code !== 'ESRCH') {
          throw error;
        }
      }
    }
    await wait(250);
    remaining = await getConfiguredPortProcesses();
  }

  if (remaining.length > 0) {
    const details = remaining.map(({ port, pid }) => `port ${port} (PID ${pid})`).join(', ');
    throw new Error(`Could not stop all applications using configured QueryGrid ports: ${details}.`);
  }
}

async function runCompanionUninstallers(event) {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const uninstallers = [
    {
      path: path.join(localAppData, 'Programs', 'querygrid-admin-server', 'Uninstall QueryGrid Admin Server.exe'),
      label: 'QueryGrid Admin Server',
    },
    {
      path: path.join(localAppData, 'Programs', 'querygrid-admin-server-configurator', 'Uninstall QueryGrid Admin Server Configurator.exe'),
      label: 'QueryGrid Admin Server Configurator',
    },
    {
      path: path.join(localAppData, 'Programs', 'querygrid-installer', 'Uninstall QueryGrid Server.exe'),
      label: 'QueryGrid Server',
    },
  ];
  const failures = [];

  for (const [index, uninstaller] of uninstallers.entries()) {
    const progress = 75 + (index * 6);
    try {
      await fs.access(uninstaller.path);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await writeUninstallLog('INFO', `Skipping ${uninstaller.label} uninstaller because it was not found at ${uninstaller.path}.`);
      sendUninstallProgress(event, progress, 'Removing companion applications...', `${uninstaller.label} is not installed; skipping.`);
      continue;
    }

    sendUninstallProgress(event, progress, 'Removing companion applications...', `Running the ${uninstaller.label} uninstaller.`);
    await writeUninstallLog('INFO', `Running ${uninstaller.label} uninstaller at ${uninstaller.path}.`);
    try {
      await execFileAsync(uninstaller.path, ['/S'], { windowsHide: true });
      await writeUninstallLog('INFO', `Uninstalled ${uninstaller.label}.`);
    } catch (error) {
      failures.push(`${uninstaller.label}: ${error.message}`);
      await writeUninstallLog('ERROR', `Could not run the ${uninstaller.label} uninstaller: ${error.message}`);
    }
  }

  if (failures.length > 0) {
    throw new Error(`Some companion applications could not be uninstalled: ${failures.join('; ')}`);
  }
}

// Drops every configured docbase, the metadata repository, then removes the install directory.
async function uninstallQueryGridServer(event, database, removeCompanionApplications = false) {
  const { host, port, username, password } = database;
  let connection;

  try {
    sendUninstallProgress(event, 5, 'Connecting to database server...', `Connecting to ${host}:${port}.`);
    await writeUninstallLog('INFO', 'Starting QueryGrid Server uninstallation.');
    const installBase = getInstallBase();
    await assertQueryGridInstallBase(installBase, getServerVersion());

    connection = await mysql.createConnection({
      host: host.trim(),
      port: Number(port),
      user: username.trim(),
      password,
      connectTimeout: 10000,
    });
    await wait(1500);

    sendUninstallProgress(event, 15, 'Executing SQL Commands...', 'Checking for configured docbases.');
    const databases = await connection.query(`SHOW DATABASES LIKE 'docbase_meta_info'`);

    if (databases[0].length > 0) {
      const [docbases] = await connection.query('SELECT docbase_name FROM docbase_meta_info.docbase_meta_info');
      const total = docbases.length;

      for (let index = 0; index < total; index += 1) {
        const { docbase_name: docbaseName } = docbases[index];
        const progress = 20 + Math.round((index / Math.max(total, 1)) * 35);
        // Names come from a database table, so they are treated as untrusted before being used in SQL.
        if (!isValidDocbaseIdentifier(docbaseName)) {
          await writeUninstallLog('WARN', `Skipped docbase with invalid name ${JSON.stringify(docbaseName)}.`);
          continue;
        }
        sendUninstallProgress(event, progress, 'Executing SQL Commands...', `Dropping docbase ${docbaseName}.`);
        await connection.query(`DROP DATABASE IF EXISTS ${connection.escapeId(docbaseName)}`);
        await writeUninstallLog('INFO', `Dropped docbase database ${docbaseName}.`);
        await wait(1500);
      }

      sendUninstallProgress(event, 58, 'Executing SQL Commands...', 'Removing docbase metadata repository.');
      await connection.query('DROP DATABASE docbase_meta_info');
      await writeUninstallLog('INFO', 'Dropped docbase_meta_info metadata database.');
      await wait(2000);
    } else {
      await writeUninstallLog('INFO', 'No docbase metadata repository was found. Skipping docbase removal.');
      sendUninstallProgress(event, 58, 'No docbases found.', 'Skipping docbase removal.');
      await wait(1000);
    }

    sendUninstallProgress(event, 70, 'Deleting QueryGrid Server directory...', 'Removing installation files from disk.');
    await fs.rm(installBase, { recursive: true, force: true });
    await writeUninstallLog('INFO', `Deleted QueryGrid Server directory: ${installBase}`);
    // Stale paths from the previous install/configure session must not resurrect the deleted product folder.
    setActiveLogPath(undefined);
    setActiveConfigureLogPath(undefined);
    if (connection) {
      await connection.end();
      connection = null;
    }
    await wait(1500);

    if (removeCompanionApplications) {
      await runCompanionUninstallers(event);
    }

    sendUninstallProgress(event, 100, 'Uninstallation completed successfully.', 'QueryGrid Server has been removed from this computer.');
    await writeUninstallLog('INFO', 'Uninstallation completed successfully.');

    return { success: true };
  } catch (error) {
    await writeUninstallLog('ERROR', `Uninstallation failed: ${error.message}`);
    return { success: false, message: error.message };
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

module.exports = {
  testUninstallConnection,
  uninstallQueryGridServer,
  getConfiguredPortProcesses,
  stopConfiguredPortProcesses,
  runCompanionUninstallers,
  sendUninstallProgress,
};
