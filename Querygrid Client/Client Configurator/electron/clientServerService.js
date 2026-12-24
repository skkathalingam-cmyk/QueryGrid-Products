const fs = require('fs/promises');
const fsSync = require('fs');
const net = require('net');
const path = require('path');

const PRODUCT_VERSION = '27.1';
const DEFAULT_INSTALL_BASE = 'C:\\QueryGrid';
const DOCBASE_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;
const CLIENT_DATABASE_CONFIG_NAME = 'clientDatabaseConfig.json';
const SERVER_DATABASE_INFO_NAME = 'serverDatabaseInfo.json';
const CLIENT_JAR_NAME = 'querygridclient.jar';
const MIN_PORT = 1024;
const MAX_PORT = 65535;

// Same resolver as the QueryGrid Server and Client Installers.
function getInstallBase() {
  try {
    const pointerPath = path.join(process.env.ProgramData || 'C:\\ProgramData', 'QueryGrid', 'installLocation.txt');
    return fsSync.readFileSync(pointerPath, 'utf8').trim() || DEFAULT_INSTALL_BASE;
  } catch (error) {
    return DEFAULT_INSTALL_BASE;
  }
}

function getProductRoot() {
  return path.join(getInstallBase(), 'product', PRODUCT_VERSION);
}

function getServerConfigDirectory() {
  return path.join(getProductRoot(), 'server', 'config');
}

function getClientConfigDirectory() {
  return path.join(getProductRoot(), 'client', 'config');
}

function isValidDocbaseName(name) {
  return typeof name === 'string' && DOCBASE_NAME_PATTERN.test(name);
}

function assertDocbaseName(name) {
  if (!isValidDocbaseName(name)) throw new Error(`Invalid docbase name: ${name}`);
}

function getClientDocbasePaths(docbaseName) {
  assertDocbaseName(docbaseName);
  const docbaseRoot = path.join(getClientConfigDirectory(), docbaseName);
  const tomcatRoot = path.join(docbaseRoot, 'tomcat');
  return {
    docbaseRoot,
    tomcatRoot,
    propertiesPath: path.join(docbaseRoot, `querygrid_client.${docbaseName}.properties`),
    databaseConfigPath: path.join(tomcatRoot, 'conf', CLIENT_DATABASE_CONFIG_NAME),
    clientAppsDirectory: path.join(tomcatRoot, 'clientapps'),
  };
}

function parseProperties(content) {
  const entries = [];
  content.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) return;
    const [key, ...rest] = trimmed.split('=');
    entries.push([key.trim(), rest.join('=').trim()]);
  });
  return Object.fromEntries(entries);
}

function serializeProperties(config, header) {
  const lines = header ? [`# ${header}`] : [];
  Object.entries(config).forEach(([key, value]) => lines.push(`${key} = ${value}`));
  return `${lines.join('\r\n')}\r\n`;
}

async function readJson(filePath) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch (error) {
    return null;
  }
}

async function listSubdirectories(directory) {
  try {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory() && isValidDocbaseName(entry.name)).map((entry) => entry.name);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

function toPort(value) {
  const text = value === undefined || value === null ? '' : String(value).trim();
  if (!/^\d+$/.test(text)) return null;
  const port = Number(text);
  return port >= 1 && port <= MAX_PORT ? port : null;
}

// Docbases set up by the Client Installer (client\config\<docbase>\querygrid_client.<docbase>.properties).
async function listClientDocbases() {
  const docbases = [];
  for (const name of await listSubdirectories(getClientConfigDirectory())) {
    const paths = getClientDocbasePaths(name);
    let properties;
    try {
      properties = parseProperties(await fs.readFile(paths.propertiesPath, 'utf8'));
    } catch (error) {
      continue;
    }
    const databaseConfig = await readJson(paths.databaseConfigPath);
    docbases.push({
      name,
      clientPort: databaseConfig?.clientPort ? String(databaseConfig.clientPort) : '',
      status: properties.CLIENT_SERVER || 'not installed',
      bundleReady: Boolean(databaseConfig),
    });
  }
  return { clientConfigDirectory: getClientConfigDirectory(), docbases };
}

// Every port already claimed: Admin Server (port) and Licensing (LSPort) of each server docbase, and the
// client port of every other client docbase.
async function getReservedPorts(excludeClientDocbase) {
  const reserved = new Map();
  for (const name of await listSubdirectories(getServerConfigDirectory())) {
    const info = await readJson(path.join(getServerConfigDirectory(), name, 'tomcat', 'conf', SERVER_DATABASE_INFO_NAME));
    const adminPort = toPort(info?.port);
    const licensingPort = toPort(info?.LSPort);
    if (adminPort) reserved.set(adminPort, `the Admin Server port of docbase ${name}`);
    if (licensingPort) reserved.set(licensingPort, `the Licensing Service port of docbase ${name}`);
  }
  for (const name of await listSubdirectories(getClientConfigDirectory())) {
    if (name === excludeClientDocbase) continue;
    const config = await readJson(getClientDocbasePaths(name).databaseConfigPath);
    const clientPort = toPort(config?.clientPort);
    if (clientPort) reserved.set(clientPort, `the client port of docbase ${name}`);
  }
  return reserved;
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => server.close(() => resolve(true)));
    server.listen(port, '0.0.0.0');
  });
}

async function validateClientPort(docbaseName, portValue, { currentPort, checkAvailability = isPortFree } = {}) {
  const port = toPort(portValue);
  if (!port || port < MIN_PORT) {
    throw new Error(`Client port must be a whole number between ${MIN_PORT} and ${MAX_PORT}.`);
  }
  const reserved = await getReservedPorts(docbaseName);
  if (reserved.has(port)) {
    throw new Error(`Port ${port} is already used as ${reserved.get(port)}.`);
  }
  // Reconfiguring on the same port: the client server of this docbase may legitimately be holding it.
  if (port !== toPort(currentPort) && !(await checkAvailability(port))) {
    throw new Error(`Port ${port} is already in use by another process on this machine.`);
  }
  return port;
}

async function validateClientJar(jarPath) {
  if (typeof jarPath !== 'string' || path.extname(jarPath).toLowerCase() !== '.jar') {
    throw new Error('Select the QueryGrid Client Server .jar file.');
  }
  const stat = await fs.stat(jarPath).catch(() => null);
  if (!stat || !stat.isFile()) throw new Error(`The client jar was not found at ${jarPath}.`);
  const handle = await fs.open(jarPath, 'r');
  try {
    const header = Buffer.alloc(2);
    await handle.read(header, 0, 2, 0);
    if (header.toString('latin1') !== 'PK') throw new Error(`${path.basename(jarPath)} is not a valid jar file.`);
  } finally {
    await handle.close();
  }
}

// Sets clientPort in clientDatabaseConfig.json, deploys the jar into clientapps and records the result in the
// docbase properties file. Any failure restores the previous files.
async function configureClientServer({ docbaseName, clientPort, jarPath }, { log = async () => {}, checkAvailability } = {}) {
  const paths = getClientDocbasePaths(docbaseName);
  const databaseConfig = await readJson(paths.databaseConfigPath);
  if (!databaseConfig) {
    throw new Error(`${CLIENT_DATABASE_CONFIG_NAME} was not found for docbase ${docbaseName}. Run the QueryGrid Client Installer for this docbase first.`);
  }
  const propertiesContent = await fs.readFile(paths.propertiesPath, 'utf8').catch(() => null);
  if (propertiesContent === null) {
    throw new Error(`querygrid_client.${docbaseName}.properties was not found. Run the QueryGrid Client Installer for this docbase first.`);
  }

  const port = await validateClientPort(docbaseName, clientPort, { currentPort: databaseConfig.clientPort, checkAvailability });
  await validateClientJar(jarPath);
  await log('INFO', `Configuring QueryGrid Client Server for docbase ${docbaseName} on port ${port}.`);

  const databaseConfigBackup = await fs.readFile(paths.databaseConfigPath);
  const targetJar = path.join(paths.clientAppsDirectory, CLIENT_JAR_NAME);
  const jarBackup = `${targetJar}.bak`;
  let jarExisted = false;
  let jarCopied = false;
  let databaseConfigWritten = false;

  try {
    await fs.writeFile(paths.databaseConfigPath, `${JSON.stringify({ ...databaseConfig, clientPort: String(port) }, null, 2)}\n`, 'utf8');
    databaseConfigWritten = true;
    await log('INFO', `Updated clientPort to ${port} in ${paths.databaseConfigPath}.`);

    await fs.mkdir(paths.clientAppsDirectory, { recursive: true });
    try {
      await fs.rename(targetJar, jarBackup);
      jarExisted = true;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await fs.copyFile(jarPath, targetJar);
    jarCopied = true;
    await log('INFO', `Copied ${jarPath} to ${targetJar}.`);

    const properties = {
      ...parseProperties(propertiesContent),
      CLIENT_SERVER: 'configured',
      CLIENT_PORT: String(port),
      CLIENT_SERVER_JAR: targetJar,
      CLIENT_CONFIGURED_ON: new Date().toISOString(),
    };
    await fs.writeFile(paths.propertiesPath, serializeProperties(properties, `QueryGrid Client installation values for docbase ${docbaseName}`), 'utf8');
    await log('INFO', `Updated ${paths.propertiesPath}.`);

    if (jarExisted) await fs.rm(jarBackup, { force: true });
    return { success: true, docbaseName, clientPort: port, jarPath: targetJar, databaseConfigPath: paths.databaseConfigPath };
  } catch (error) {
    await log('ERROR', `Client Server configuration failed for ${docbaseName}: ${error.message}. Restoring previous files.`);
    if (jarCopied) await fs.rm(targetJar, { force: true }).catch(() => {});
    if (jarExisted) await fs.rename(jarBackup, targetJar).catch(() => {});
    if (databaseConfigWritten) await fs.writeFile(paths.databaseConfigPath, databaseConfigBackup).catch(() => {});
    await fs.writeFile(paths.propertiesPath, propertiesContent, 'utf8').catch(() => {});
    throw error;
  }
}

module.exports = {
  CLIENT_DATABASE_CONFIG_NAME,
  CLIENT_JAR_NAME,
  getInstallBase,
  getClientDocbasePaths,
  listClientDocbases,
  getReservedPorts,
  validateClientPort,
  validateClientJar,
  configureClientServer,
};
