const fs = require('fs/promises');
const fsSync = require('fs');
const path = require('path');
const { CLIENT_PRODUCT_VERSION } = require('./version');

const DEFAULT_INSTALL_BASE = 'C:\\QueryGrid';
const DOCBASE_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;

// Written by the QueryGrid Server Installer; remembers the install base the user chose for the product.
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

function getProductRoot() {
  return path.join(getInstallBase(), 'product', CLIENT_PRODUCT_VERSION);
}

// The QueryGrid Server Installer keeps its config, install and logs folders under product\<version>\server.
function getServerRoot() {
  return path.join(getProductRoot(), 'server');
}

function getServerConfigPath() {
  return path.join(getServerRoot(), 'config', 'querygrid_server.config.properties');
}

function getQgServerInfoPath() {
  return path.join(getServerRoot(), 'config', 'qgServerInfo.json');
}

// Written by the QueryGrid Server Installer when the docbase was added.
function getServerDocbaseDatabaseInfoPath(docbaseName) {
  if (!isValidDocbaseName(docbaseName)) {
    throw new Error(`Invalid docbase name: ${docbaseName}`);
  }
  return path.join(getServerRoot(), 'config', docbaseName, 'tomcat', 'conf', 'serverDatabaseInfo.json');
}

function getClientRoot() {
  return path.join(getProductRoot(), 'client');
}

function getClientInstallDirectory() {
  return path.join(getClientRoot(), 'install');
}

function getClientConfigDirectory() {
  return path.join(getClientRoot(), 'config');
}

function getClientLogDirectory() {
  return path.join(getClientRoot(), 'logs');
}

function isValidDocbaseName(name) {
  return typeof name === 'string' && DOCBASE_NAME_PATTERN.test(name);
}

function getClientDocbaseRoot(docbaseName) {
  if (!isValidDocbaseName(docbaseName)) {
    throw new Error(`Invalid docbase name: ${docbaseName}`);
  }
  return path.join(getClientConfigDirectory(), docbaseName);
}

function getClientTomcatRoot(docbaseName) {
  return path.join(getClientDocbaseRoot(docbaseName), 'tomcat');
}

function getClientPropertiesPath(docbaseName) {
  return path.join(getClientDocbaseRoot(docbaseName), `querygrid_client.${docbaseName}.properties`);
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

function serializeProperties(config, header) {
  const lines = header ? [`# ${header}`] : [];
  Object.entries(config).forEach(([key, value]) => lines.push(`${key} = ${value}`));
  return `${lines.join('\r\n')}\r\n`;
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
  const configPath = getServerConfigPath();
  try {
    const config = parseProperties(await fs.readFile(configPath, 'utf8'));
    return { found: true, configPath, config, docbases: extractDocbases(config) };
  } catch (error) {
    return { found: false, configPath, config: {}, docbases: [] };
  }
}

async function readQgServerInfo() {
  try {
    return JSON.parse(await fs.readFile(getQgServerInfoPath(), 'utf8'));
  } catch (error) {
    return {};
  }
}

module.exports = {
  getInstallLocationPointerPath,
  getInstallBase,
  getProductRoot,
  getServerConfigPath,
  getClientRoot,
  getClientInstallDirectory,
  getClientConfigDirectory,
  getClientLogDirectory,
  getClientPropertiesPath,
  getClientDocbaseRoot,
  getClientTomcatRoot,
  getServerDocbaseDatabaseInfoPath,
  isValidDocbaseName,
  parseProperties,
  serializeProperties,
  readServerConfig,
  readQgServerInfo,
};
