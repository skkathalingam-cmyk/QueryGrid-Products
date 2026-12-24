const fs = require('fs/promises');
const fsSync = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const { SERVER_BUNDLE_VERSION } = require('./serverVersion');
const { secureDirectory } = require('./fsSecurity');

const execFileAsync = promisify(execFile);

const DEFAULT_INSTALL_BASE = 'C:\\QueryGrid';

// Fixed, version-independent location that remembers where the user chose to install QueryGrid Server,
// since the actual install directory is user-selectable and can't be used to locate itself.
function getInstallLocationPointerPath() {
  return path.join(process.env.ProgramData || 'C:\\ProgramData', 'QueryGrid', 'installLocation.txt');
}

function getInstallBase() {
  try {
    const pointer = fsSync.readFileSync(getInstallLocationPointerPath(), 'utf8').trim();
    return pointer || DEFAULT_INSTALL_BASE;
  } catch (error) {
    return DEFAULT_INSTALL_BASE;
  }
}

async function setInstallBase(basePath) {
  const pointerPath = getInstallLocationPointerPath();
  await fs.mkdir(path.dirname(pointerPath), { recursive: true });
  // Ordinary users can create folders under ProgramData; lock ours so they can't redirect the install location.
  try {
    await secureDirectory(path.dirname(pointerPath));
  } catch (error) {
    throw new Error(`Could not secure ${path.dirname(pointerPath)}. If another user created it, delete it as an administrator and retry. ${error.message}`);
  }
  await fs.writeFile(pointerPath, basePath, 'utf8');
  if (process.platform === 'win32') {
    await execFileAsync('icacls.exe', [pointerPath, '/reset', '/Q'], { windowsHide: true });
  }
}

function getServerVersion() {
  return SERVER_BUNDLE_VERSION;
}

// Server files live in <base>\product\<version>\server\{config,install,logs}; the client uses the sibling client folder.
function getInstallRoot() {
  return path.join(getInstallBase(), 'product', getServerVersion(), 'server');
}

function getConfigPath() {
  return path.join(getInstallRoot(), 'config', 'querygrid_server.config.properties');
}

function getQgServerInfoPath() {
  return path.join(getInstallRoot(), 'config', 'qgServerInfo.json');
}

async function getLicensingConfiguredDocbases() {
  const serverInfo = await readQgServerInfo();
  const configuredDocbases = Object.entries(serverInfo)
    .filter(([, details]) => details?.qgLS === 'configured')
    .map(([docbaseName]) => docbaseName);

  if (configuredDocbases.length > 0) {
    return configuredDocbases;
  }

  try {
    const configPath = path.join(getInstallRoot(), 'config', 'qg_ls_config.json');
    const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
    return config.lsConfigured === true && config.docbaseName ? [config.docbaseName] : [];
  } catch (error) {
    return [];
  }
}

async function readQgServerInfo() {
  try {
    const content = await fs.readFile(getQgServerInfoPath(), 'utf8');
    return JSON.parse(content);
  } catch (error) {
    return {};
  }
}

async function addDocbaseToQgServerInfo(docbaseName, serverPort) {
  const info = await readQgServerInfo();
  info[docbaseName] = {
    port: Number(serverPort),
    admin_server: 'not installed',
    qg_client: 'not installed',
  };
  await fs.writeFile(getQgServerInfoPath(), JSON.stringify(info, null, 2), 'utf8');
  return info;
}

async function ensureQgServerInfoFile() {
  const infoPath = getQgServerInfoPath();
  try {
    await fs.access(infoPath);
  } catch (error) {
    await fs.mkdir(path.dirname(infoPath), { recursive: true });
    await fs.writeFile(infoPath, '{}', 'utf8');
  }
  return infoPath;
}

// Every port a docbase occupies: its server port and, once licensing is configured, its LS port.
function collectUsedPorts(info) {
  return Object.entries(info || {}).flatMap(([docbaseName, details]) => {
    const ports = [];
    const serverPort = Number(details?.port);
    if (Number.isInteger(serverPort) && serverPort > 0) {
      ports.push({ docbaseName, port: serverPort, kind: 'server' });
    }
    const lsPort = Number(details?.LSPort);
    if (details?.LSPort != null && Number.isInteger(lsPort) && lsPort > 0) {
      ports.push({ docbaseName, port: lsPort, kind: 'licensing' });
    }
    return ports;
  });
}

async function getUsedDocbasePorts() {
  return collectUsedPorts(await readQgServerInfo());
}

function isValidPort(value) {
  const port = Number(value);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

// Returns an error message when the docbase can't take the Licensing Service on the given port, otherwise null.
function validateLicensingTarget(info, docbaseName, lsPort) {
  const docbaseInfo = info?.[docbaseName];
  if (!docbaseInfo) {
    return `QueryGrid Server information for docbase ${docbaseName} was not found.`;
  }
  if (docbaseInfo.qgLS === 'configured') {
    return `Docbase ${docbaseName} is already configured for the Licensing Service.`;
  }
  if (docbaseInfo.admin_server === 'installed') {
    return `Docbase ${docbaseName} has Admin Server installed. The Licensing Service needs a dedicated docbase; uninstall Admin Server from it first or choose another docbase.`;
  }
  if (!isValidPort(lsPort)) {
    return 'Licensing Service port must be a whole number between 1 and 65535.';
  }
  const conflict = collectUsedPorts(info).find((entry) => entry.port === Number(lsPort));
  if (conflict) {
    return `Port ${lsPort} is already used by docbase ${conflict.docbaseName} (${conflict.kind} port).`;
  }
  return null;
}

async function markDocbaseLicensingConfigured(docbaseName, lsPort) {
  const info = await readQgServerInfo();
  const docbaseInfo = info[docbaseName];
  if (!docbaseInfo) {
    throw new Error(`QueryGrid Server information for docbase ${docbaseName} was not found.`);
  }

  info[docbaseName] = {
    ...docbaseInfo,
    qgLS: 'configured',
    port: Number(docbaseInfo.port),
    LSPort: Number(lsPort),
  };
  await fs.writeFile(getQgServerInfoPath(), JSON.stringify(info, null, 2), 'utf8');
  return info[docbaseName];
}

async function removeDocbaseFromQgServerInfo(docbaseName) {
  const info = await readQgServerInfo();
  delete info[docbaseName];
  await fs.writeFile(getQgServerInfoPath(), JSON.stringify(info, null, 2), 'utf8');
  return info;
}

function parseProperties(content) {
  const config = {};
  content.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) {
      return;
    }
    const [key, ...rest] = trimmed.split('=');
    config[key.trim()] = rest.join('=').trim();
  });
  return config;
}

function serializeProperties(config) {
  return Object.entries(config).map(([key, value]) => `${key} = ${value}`).join('\r\n') + '\r\n';
}

// Docbase entries live under DB_DOCBASE (primary) and DB_DOCBASE1..n (additional).
function extractDocbases(config) {
  const docbases = [];
  if (config.DB_DOCBASE) {
    docbases.push({ name: config.DB_DOCBASE, isPrimary: true });
  }

  Object.keys(config)
    .filter((key) => /^DB_DOCBASE\d+$/.test(key))
    .sort((a, b) => Number(a.replace('DB_DOCBASE', '')) - Number(b.replace('DB_DOCBASE', '')))
    .forEach((key) => docbases.push({ name: config[key], isPrimary: false }));

  return docbases;
}

async function readServerConfig() {
  const configPath = getConfigPath();

  try {
    const content = await fs.readFile(configPath, 'utf8');
    const config = parseProperties(content);
    return { found: true, configPath, config, docbases: extractDocbases(config) };
  } catch (error) {
    return { found: false, configPath, config: {}, docbases: [] };
  }
}

function getNextDocbaseIndex(config) {
  const indices = Object.keys(config)
    .filter((key) => /^DB_DOCBASE\d+$/.test(key))
    .map((key) => Number(key.replace('DB_DOCBASE', '')));
  return indices.length ? Math.max(...indices) + 1 : 1;
}

async function addDocbaseToConfig(docbaseName, isPrimary) {
  const configPath = getConfigPath();
  const content = await fs.readFile(configPath, 'utf8');
  const config = parseProperties(content);

  if (isPrimary && config.DB_DOCBASE) {
    const nextIndex = getNextDocbaseIndex(config);
    config[`DB_DOCBASE${nextIndex}`] = config.DB_DOCBASE;
  }

  if (isPrimary) {
    config.DB_DOCBASE = docbaseName;
  } else {
    const nextIndex = getNextDocbaseIndex(config);
    config[`DB_DOCBASE${nextIndex}`] = docbaseName;
  }

  await fs.writeFile(configPath, serializeProperties(config), 'utf8');
  return config;
}

async function removeDocbaseFromConfig(docbaseName) {
  const configPath = getConfigPath();
  const content = await fs.readFile(configPath, 'utf8');
  const config = parseProperties(content);

  Object.keys(config)
    .filter((key) => key === 'DB_DOCBASE' || /^DB_DOCBASE\d+$/.test(key))
    .forEach((key) => {
      if (config[key] === docbaseName) {
        delete config[key];
      }
    });

  await fs.writeFile(configPath, serializeProperties(config), 'utf8');
  return config;
}

module.exports = {
  getServerVersion,
  getInstallBase,
  getInstallLocationPointerPath,
  getInstallRoot,
  setInstallBase,
  getConfigPath,
  getLicensingConfiguredDocbases,
  readServerConfig,
  addDocbaseToConfig,
  removeDocbaseFromConfig,
  getQgServerInfoPath,
  readQgServerInfo,
  ensureQgServerInfoFile,
  collectUsedPorts,
  getUsedDocbasePorts,
  isValidPort,
  validateLicensingTarget,
  addDocbaseToQgServerInfo,
  markDocbaseLicensingConfigured,
  removeDocbaseFromQgServerInfo,
};
