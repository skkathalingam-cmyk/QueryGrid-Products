const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { app } = require('electron');
const extractZip = require('extract-zip');
const { CLIENT_PRODUCT_VERSION } = require('./version');
const { writeInstallerLog, setActiveLogPath } = require('./logger');
const { inspectDocbases } = require('./database');
const {
  getInstallBase,
  getClientRoot,
  getClientInstallDirectory,
  getClientConfigDirectory,
  getClientLogDirectory,
  getClientPropertiesPath,
  getClientTomcatRoot,
  getServerDocbaseDatabaseInfoPath,
  isValidDocbaseName,
  serializeProperties,
  readServerConfig,
} = require('./configStore');
const {
  BUNDLE_DIRECTORIES,
  buildClientDatabaseConfig,
  buildClientBundleFiles,
  restrictConfDirectory,
} = require('./docbaseBundle');
const {
  CLIENT_BUNDLE_NAME,
  CHECKSUM_MANIFEST_NAME,
  CONFIGURATOR_SETUP_NAME,
  PLUGIN_EXTENDER_SETUP_NAME,
  readChecksumManifest,
  verifySetupFile,
  findFile,
} = require('./bundleIntegrity');

const SUPPORTED_LANGUAGES = ['en', 'es', 'fr', 'de'];
const STEP_DELAY_MS = 350;

const wait = (duration) => new Promise((resolve) => setTimeout(resolve, duration));

async function pathExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

// Undo actions run in reverse order so a failed installation leaves the machine as it found it.
function createRollback() {
  const actions = [];
  return {
    add(description, undo) {
      actions.push({ description, undo });
    },
    async run() {
      const failures = [];
      for (const { description, undo } of actions.reverse()) {
        try {
          await undo();
          await writeInstallerLog('INFO', `Rollback: ${description}.`);
        } catch (error) {
          failures.push(description);
          await writeInstallerLog('ERROR', `Rollback failed (${description}): ${error.message}`);
        }
      }
      return failures;
    },
  };
}

// Creates the directory and registers removal of the topmost folder this call created.
async function createDirectory(directory, rollback) {
  let topmostMissing = null;
  let current = directory;
  while (!(await pathExists(current))) {
    topmostMissing = current;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  await fs.mkdir(directory, { recursive: true });
  if (topmostMissing) {
    rollback.add(`removed ${topmostMissing}`, () => fs.rm(topmostMissing, { recursive: true, force: true }));
  }
}

async function writeFileWithRollback(filePath, content, rollback) {
  let previous = null;
  try {
    previous = await fs.readFile(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await fs.writeFile(filePath, content, 'utf8');
  rollback.add(previous ? `restored ${filePath}` : `removed ${filePath}`, () => (
    previous ? fs.writeFile(filePath, previous) : fs.rm(filePath, { force: true })
  ));
}

async function copyFileWithRollback(source, destination, rollback) {
  const existed = await pathExists(destination);
  await fs.copyFile(source, destination);
  if (!existed) {
    rollback.add(`removed ${destination}`, () => fs.rm(destination, { force: true }));
  }
}

function getChecksumManifestPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, CHECKSUM_MANIFEST_NAME)
    : path.join(app.getAppPath(), 'buildResources', CHECKSUM_MANIFEST_NAME);
}

function getLocalesDirectory() {
  return path.join(app.getAppPath(), 'locales');
}

// Same search order as the QueryGrid Server Installer: beside the installer first, then Desktop/Downloads (one level deep).
async function findClientBundle() {
  const launchDirectories = [...new Set([
    process.cwd(),
    path.dirname(app.getPath('exe')),
    process.resourcesPath,
    ...(app.isPackaged ? [] : [app.getAppPath()]),
    app.getPath('desktop'),
    app.getPath('downloads'),
  ])];
  const candidateDirectories = [...launchDirectories];

  for (const directory of launchDirectories.slice(-2)) {
    try {
      const entries = await fs.readdir(directory, { withFileTypes: true });
      candidateDirectories.push(...entries.filter((entry) => entry.isDirectory()).map((entry) => path.join(directory, entry.name)));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  for (const directory of candidateDirectories) {
    const bundlePath = path.join(directory, CLIENT_BUNDLE_NAME);
    if (await pathExists(bundlePath)) return bundlePath;
  }
  throw new Error(`${CLIENT_BUNDLE_NAME} was not found beside the installer or in Desktop/Downloads folders.`);
}

// Packaged builds always verify; a development run without a generated manifest copies unverified files and says so.
async function loadChecksumManifest() {
  const manifestPath = getChecksumManifestPath();
  if (!app.isPackaged && !(await pathExists(manifestPath))) {
    await writeInstallerLog('WARN', `No client bundle checksum manifest at ${manifestPath}; setup files will not be verified (development run).`);
    return null;
  }
  return readChecksumManifest(manifestPath);
}

function validateOptions(options, server) {
  const docbases = Array.isArray(options?.docbases) ? options.docbases : [];
  if (docbases.length === 0) {
    throw new Error('Select at least one docbase.');
  }
  const configured = new Set(server.docbases.map((docbase) => docbase.name));
  for (const name of docbases) {
    if (!isValidDocbaseName(name) || !configured.has(name)) {
      throw new Error(`Docbase ${name} is not configured in the QueryGrid Server configuration.`);
    }
  }
  const language = SUPPORTED_LANGUAGES.includes(options?.language) ? options.language : 'en';
  return {
    docbases: [...new Set(docbases)],
    language,
    pluginExtender: options?.components?.pluginExtender !== false,
    languagePacks: options?.components?.languagePacks !== false,
  };
}

function buildClientProperties({ server, docbase, language, components, tomcatRoot }) {
  return {
    CLIENT_VERSION: CLIENT_PRODUCT_VERSION,
    CLIENT_BUILD_VERSION: app.getVersion(),
    INSTALLED_ON: new Date().toISOString(),
    INSTALL_BASE: getInstallBase(),
    CLIENT_HOME: getClientRoot(),
    CLIENT_INSTALL_DIRECTORY: getClientInstallDirectory(),
    INTERFACE_LANGUAGE: language,
    SERVER_VERSION: server.config.SERVER_VERSION || '',
    DB_TYPE: server.config.DB_TYPE || 'mysql',
    DB_HOST: server.config.DB_HOST || '',
    DB_PORT: server.config.DB_PORT || '',
    DOCBASE_NAME: docbase.name,
    DOCBASE_VERSION: docbase.version,
    DOCBASE_PRIMARY: String(docbase.isPrimary),
    CLIENT_DOCBASE_HOME: tomcatRoot,
    COMPONENT_CLIENT_CONFIGURATOR: 'installed',
    COMPONENT_PLUGIN_EXTENDER: components.pluginExtender ? 'installed' : 'not installed',
    COMPONENT_LANGUAGE_PACKS: components.languagePacks ? 'installed' : 'not installed',
    CLIENT_SERVER: 'not installed',
  };
}

async function readServerDatabaseInfo(docbaseName) {
  const infoPath = getServerDocbaseDatabaseInfoPath(docbaseName);
  try {
    return { infoPath, info: JSON.parse(await fs.readFile(infoPath, 'utf8')) };
  } catch (error) {
    return { infoPath, info: null, error: error.message };
  }
}

// Creates client\config\<docbase>\tomcat with bin/conf/logs/clientapps and the docbase's clientDatabaseConfig.json.
async function createClientDocbaseBundle({ server, docbaseName, credentials, rollback, log }) {
  const tomcatRoot = getClientTomcatRoot(docbaseName);
  for (const directory of BUNDLE_DIRECTORIES) {
    await createDirectory(path.join(tomcatRoot, directory), rollback);
  }

  const { infoPath, info, error } = await readServerDatabaseInfo(docbaseName);
  if (info) {
    await log('INFO', `Read docbase ${docbaseName} database settings from ${infoPath}.`);
  } else {
    await log('WARN', `Could not read ${infoPath} (${error}); ${docbaseName} database settings were built from the server configuration and the entered superuser. Admin Server system user and port must be set by the Client Configurator.`);
  }
  const databaseConfig = buildClientDatabaseConfig({ serverDatabaseInfo: info, serverConfig: server.config, docbaseName, credentials });
  const files = buildClientBundleFiles({ docbaseName, javaPath: server.config.JAVA_PATH, databaseConfig });
  for (const { file, content } of files) {
    await writeFileWithRollback(path.join(tomcatRoot, file), content, rollback);
  }

  const confDir = path.join(tomcatRoot, 'conf');
  const aclError = await restrictConfDirectory(confDir);
  if (aclError) {
    await log('WARN', `Could not restrict access to ${confDir}: ${aclError}`);
  } else {
    await log('INFO', `Restricted ${confDir} to Administrators, SYSTEM and the installing user.`);
  }
  return tomcatRoot;
}

async function installQueryGridClient(event, options, credentials) {
  const send = async (progress, status, log, level = 'INFO') => {
    event.sender.send('installation-progress', { progress, status, log });
    await writeInstallerLog(level, log);
    await wait(STEP_DELAY_MS);
  };
  const rollback = createRollback();
  let stagingDirectory;

  try {
    await send(5, 'Starting installation...', 'Starting QueryGrid Client installation.');

    const server = await readServerConfig();
    if (!server.found) {
      throw new Error(`QueryGrid Server configuration was not found at ${server.configPath}.`);
    }
    const settings = validateOptions(options, server);
    await send(10, 'Reading QueryGrid Server configuration...', `Read QueryGrid Server configuration from ${server.configPath}.`);

    const inspection = await inspectDocbases(credentials);
    if (!inspection.success) {
      throw new Error(`Could not verify the docbases: ${inspection.message}`);
    }
    const selectedDocbases = settings.docbases.map((name) => inspection.docbases.find((docbase) => docbase.name === name));
    const unavailable = settings.docbases.filter((name, index) => !selectedDocbases[index]?.available);
    if (unavailable.length > 0) {
      throw new Error(`These docbases are not reachable on the database server: ${unavailable.join(', ')}.`);
    }
    await send(15, 'Verifying docbases...', `Verified docbases on ${server.config.DB_HOST}:${server.config.DB_PORT}: ${settings.docbases.join(', ')}.`);

    const clientRoot = getClientRoot();
    const installDirectory = getClientInstallDirectory();
    // Logs are created first and never rolled back, so a failed installation can still be diagnosed.
    await fs.mkdir(getClientLogDirectory(), { recursive: true });
    setActiveLogPath(path.join(getClientLogDirectory(), 'client_install.log'));
    await createDirectory(installDirectory, rollback);
    await createDirectory(getClientConfigDirectory(), rollback);
    await send(25, 'Creating the client directories...', `Created client directory ${clientRoot}.`);

    const bundlePath = await findClientBundle();
    await send(30, 'Locating the client bundle...', `Found client bundle ${bundlePath}.`);

    const manifest = await loadChecksumManifest();
    stagingDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'querygrid-client-'));
    await extractZip(bundlePath, { dir: stagingDirectory });
    await send(40, 'Extracting the client bundle...', `Extracted ${path.basename(bundlePath)}.`);

    const applications = [
      { setupName: CONFIGURATOR_SETUP_NAME, label: 'QueryGrid Client Configurator', progress: 55 },
      ...(settings.pluginExtender ? [{ setupName: PLUGIN_EXTENDER_SETUP_NAME, label: 'QueryGrid Plugin Extender', progress: 70 }] : []),
    ];
    for (const application of applications) {
      const setupPath = await findFile(stagingDirectory, application.setupName);
      if (!setupPath) {
        throw new Error(`${application.setupName} was not found in ${CLIENT_BUNDLE_NAME}.`);
      }
      if (manifest) {
        const checksum = await verifySetupFile(setupPath, application.setupName, manifest);
        await writeInstallerLog('INFO', `Verified ${application.setupName} sha256 ${checksum}.`);
      }
      await copyFileWithRollback(setupPath, path.join(installDirectory, application.setupName), rollback);
      await send(application.progress, `Copying ${application.label}...`, `Copied ${application.label} to ${installDirectory}.`);
    }
    if (!settings.pluginExtender) {
      await send(70, 'Skipping QueryGrid Plugin Extender...', 'QueryGrid Plugin Extender was not selected and was skipped.');
    }

    if (settings.languagePacks) {
      const languagesDirectory = path.join(installDirectory, 'languages');
      await createDirectory(languagesDirectory, rollback);
      for (const language of SUPPORTED_LANGUAGES) {
        await copyFileWithRollback(path.join(getLocalesDirectory(), `${language}.json`), path.join(languagesDirectory, `${language}.json`), rollback);
      }
      await send(80, 'Installing language packs...', `Installed language packs (${SUPPORTED_LANGUAGES.join(', ')}) to ${languagesDirectory}.`);
    } else {
      await send(80, 'Skipping language packs...', 'Language packs were not selected and were skipped.');
    }

    const propertiesFiles = [];
    for (const [index, docbase] of selectedDocbases.entries()) {
      const propertiesPath = getClientPropertiesPath(docbase.name);
      await createDirectory(path.dirname(propertiesPath), rollback);
      const tomcatRoot = await createClientDocbaseBundle({ server, docbaseName: docbase.name, credentials, rollback, log: writeInstallerLog });
      const properties = buildClientProperties({ server, docbase, language: settings.language, components: settings, tomcatRoot });
      await writeFileWithRollback(propertiesPath, serializeProperties(properties, `QueryGrid Client installation values for docbase ${docbase.name}`), rollback);
      propertiesFiles.push(propertiesPath);
      const progress = 80 + Math.round(((index + 1) / selectedDocbases.length) * 15);
      await send(progress, 'Writing client configuration...', `Created ${tomcatRoot} and wrote ${propertiesPath}.`);
    }

    await send(100, 'Installation completed successfully.', 'QueryGrid Client installation completed successfully.');
    return {
      success: true,
      clientRoot,
      installDirectory,
      docbases: settings.docbases,
      components: {
        configurator: true,
        pluginExtender: settings.pluginExtender,
        languagePacks: settings.languagePacks,
      },
      propertiesFiles,
    };
  } catch (error) {
    await writeInstallerLog('ERROR', `Installation failed: ${error.message}`);
    const failures = await rollback.run();
    event.sender.send('installation-progress', { progress: 100, status: 'Installation failed.', log: error.message, failed: true });
    return { success: false, message: error.message, rolledBack: failures.length === 0 };
  } finally {
    if (stagingDirectory) await fs.rm(stagingDirectory, { recursive: true, force: true });
  }
}

module.exports = {
  SUPPORTED_LANGUAGES,
  installQueryGridClient,
};
