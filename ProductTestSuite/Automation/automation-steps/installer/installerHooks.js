'use strict';

const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const { Before } = require('../../../Config/scripts/fixtures');
const { registerCloseHandler } = require('../../../Config/scripts/commonSteps');
const { waitForExit } = require('../../../Config/scripts/appLauncher');
const testData = require('../../../Config/scripts/testData');
const { ExitSetupDialog } = require('../../automation-pageobjects/installer/ExitSetupDialog');

const SERVER_VERSION = '27.1';
const DOCBASE_META_TABLE = `CREATE TABLE IF NOT EXISTS docbase_meta_info.docbase_meta_info (
  id INT AUTO_INCREMENT PRIMARY KEY,
  docbase_name VARCHAR(255),
  docbase_superuser_name VARCHAR(255),
  docbase_superuser_password VARCHAR(255),
  docbase_version VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)`;

// Every Installer scenario runs against a private ProgramData/LocalAppData, so the install location
// pointer, the QueryGrid folder and the "installed" detection never touch the real machine.
const sandbox = {
  root: () => path.join(testData.require('sandbox.root'), 'installer'),
  programData: () => path.join(sandbox.root(), 'ProgramData'),
  localAppData: () => path.join(sandbox.root(), 'LocalAppData'),
  installBase: () => path.join(sandbox.root(), 'QueryGrid'),
  installRoot: () => path.join(sandbox.installBase(), 'product', SERVER_VERSION, 'server'),
  configFile: () => path.join(sandbox.installRoot(), 'config', 'querygrid_server.config.properties'),
  serverInfoFile: () => path.join(sandbox.installRoot(), 'config', 'qgServerInfo.json'),
};

// ${installer.sandbox} is the scenario sandbox folder; other ${key} tokens come from Config/testdata.properties.
function resolveText(text) {
  return testData.resolve(String(text).replace(/\$\{installer\.sandbox\}/g, sandbox.root().replace(/\$/g, '$$$$')));
}

async function withMysql(work) {
  const connection = await mysql.createConnection({
    ...testData.mysqlConfig(),
    connectTimeout: 10000,
    // MySQL 8 caching_sha2_password needs TLS (or a trusted RSA key) for the first sign-in; the test
    // server uses its auto-generated self-signed certificate.
    ssl: { rejectUnauthorized: false },
  });
  try {
    return await work(connection);
  } finally {
    await connection.end();
  }
}

// Drops the docbases a previous scenario created (prefix docbase.prefix) and their metadata rows.
async function resetTestDocbases() {
  const prefix = testData.get('docbase.prefix', 'qgs_');
  await withMysql(async (connection) => {
    const [rows] = await connection.query('SELECT SCHEMA_NAME AS name FROM information_schema.SCHEMATA WHERE SCHEMA_NAME LIKE ?', [`${prefix}%`]);
    for (const { name } of rows) await connection.query(`DROP DATABASE ${connection.escapeId(name)}`);
    await connection.query('CREATE DATABASE IF NOT EXISTS docbase_meta_info');
    await connection.query(DOCBASE_META_TABLE);
    await connection.query('DELETE FROM docbase_meta_info.docbase_meta_info WHERE docbase_name LIKE ?', [`${prefix}%`]);
  });
}

async function removeSandbox() {
  await fs.promises.rm(sandbox.root(), { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
}

Before(async ({ appEnv }) => {
  await removeSandbox();
  fs.mkdirSync(sandbox.programData(), { recursive: true });
  fs.mkdirSync(sandbox.localAppData(), { recursive: true });
  appEnv.ProgramData = sandbox.programData();
  appEnv.LOCALAPPDATA = sandbox.localAppData();
});

Before({ tags: '@mysql' }, async ({ $test }) => {
  $test.skip(!testData.isMysqlConfigured(), 'mysql.user is not set in Config/testdata.properties (or testdata.local.properties)');
});

// @installed: QueryGrid Server 27.1 is "installed" in the sandbox (configuration file present) and
// points at the test MySQL server, so the Installer opens with Uninstall/Configure.
Before({ tags: '@installed' }, async () => {
  const pointer = path.join(sandbox.programData(), 'QueryGrid', 'installLocation.txt');
  fs.mkdirSync(path.dirname(pointer), { recursive: true });
  fs.writeFileSync(pointer, sandbox.installBase(), 'utf8');
  fs.mkdirSync(path.dirname(sandbox.configFile()), { recursive: true });
  fs.mkdirSync(path.join(sandbox.installRoot(), 'logs'), { recursive: true });
  const { host, port } = testData.mysqlConfig();
  const lines = [
    `SERVER_VERSION = ${SERVER_VERSION}`,
    `JAVA_PATH = ${testData.get('java.home', 'C:\\Program Files\\Java\\jdk-21')}`,
    'DB_TYPE = mysql',
    `DB_HOST = ${host}`,
    `DB_PORT = ${port}`,
  ];
  fs.writeFileSync(sandbox.configFile(), `${lines.join('\r\n')}\r\n`, 'utf8');
  fs.writeFileSync(sandbox.serverInfoFile(), '{}', 'utf8');
  if (testData.isMysqlConfigured()) await resetTestDocbases();
});

// "Close Application" for the Installer: closing the window raises the in-app "Exit Setup?" popup,
// which is confirmed with Yes. If a popup is already open (e.g. after Cancel) it is confirmed directly.
registerCloseHandler('installer', async ({ electronApp, window }) => {
  const dialog = new ExitSetupDialog(window);
  if (!(await dialog.dialog.isVisible().catch(() => false))) {
    await ExitSetupDialog.requestWindowClose(electronApp);
    const prompted = await Promise.race([
      dialog.yesButton.waitFor({ state: 'visible', timeout: 15000 }).then(() => true),
      waitForExit(electronApp, 15000).then((exited) => (exited ? false : new Promise(() => {}))),
    ]).catch(() => false);
    if (!prompted) return;
  }
  await dialog.answerYes();
});

module.exports = { sandbox, resolveText, withMysql };
