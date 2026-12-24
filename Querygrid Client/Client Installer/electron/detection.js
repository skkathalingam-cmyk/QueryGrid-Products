const fs = require('fs/promises');
const path = require('path');
const { CLIENT_PRODUCT_VERSION } = require('./version');
const {
  getInstallBase,
  getClientRoot,
  getClientConfigDirectory,
  isValidDocbaseName,
  parseProperties,
  readServerConfig,
} = require('./configStore');

async function readClientInstallations() {
  let entries;
  try {
    entries = await fs.readdir(getClientConfigDirectory(), { withFileTypes: true });
  } catch (error) {
    return [];
  }

  const installations = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !isValidDocbaseName(entry.name)) continue;
    const propertiesPath = path.join(getClientConfigDirectory(), entry.name, `querygrid_client.${entry.name}.properties`);
    try {
      const properties = parseProperties(await fs.readFile(propertiesPath, 'utf8'));
      installations.push({ docbase: entry.name, propertiesPath, properties });
    } catch (error) {
      // A docbase folder without its properties file is not a client installation.
    }
  }
  return installations;
}

// The client counts as installed once at least one docbase has a querygrid_client.<docbase>.properties file.
async function detectInstallation() {
  const [server, clientDocbases] = await Promise.all([readServerConfig(), readClientInstallations()]);
  return {
    productVersion: CLIENT_PRODUCT_VERSION,
    installBase: getInstallBase(),
    clientRoot: getClientRoot(),
    installed: clientDocbases.length > 0,
    clientVersion: clientDocbases[0]?.properties.CLIENT_VERSION || '',
    server,
    client: { docbases: clientDocbases },
  };
}

module.exports = {
  detectInstallation,
  readClientInstallations,
};
