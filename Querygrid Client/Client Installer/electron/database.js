const fs = require('fs/promises');
const mysql = require('mysql2/promise');
const { readServerConfig, readQgServerInfo } = require('./configStore');
const { writeInstallerLog } = require('./logger');

// The database endpoint always comes from the QueryGrid Server configuration; only the superuser is user-supplied.
async function openConnection(credentials) {
  const server = await readServerConfig();
  if (!server.found) {
    throw new Error(`QueryGrid Server configuration was not found at ${server.configPath}.`);
  }
  const username = String(credentials?.username || '').trim();
  const password = String(credentials?.password || '');
  if (!username || !password) {
    throw new Error('Enter the superuser name and password.');
  }
  const ssl = await buildSslOptions(server.config);
  let connection;
  try {
    // The server's RSA public key is never fetched over the wire (allowPublicKeyRetrieval stays off), so the
    // superuser password is only sent over verified TLS or via a server-side cached login.
    connection = await mysql.createConnection({
      host: server.config.DB_HOST,
      port: Number(server.config.DB_PORT),
      user: username,
      password,
      connectTimeout: 10000,
      ...(ssl ? { ssl } : {}),
    });
  } catch (error) {
    throw describeConnectionError(error, Boolean(ssl));
  }
  return { connection, server, username };
}

// Optional key in querygrid_server.config.properties:
//   DB_SSL_CA = path to the CA certificate (PEM) dedicated to this database server, e.g. MySQL's auto-generated ca.pem.
// The server certificate must chain to this pinned CA. mysql2 does not verify the certificate host name, so the CA must not
// be a public or shared CA; with a dedicated CA, only that database server can present a trusted certificate.
async function buildSslOptions(config) {
  const caPath = String(config.DB_SSL_CA || '').trim();
  if (!caPath) return null;
  let ca;
  try {
    ca = await fs.readFile(caPath, 'utf8');
  } catch (error) {
    throw new Error(`Unable to read the database CA certificate (DB_SSL_CA) at ${caPath}: ${error.message}`);
  }
  return { ca, rejectUnauthorized: true, minVersion: 'TLSv1.2' };
}

function describeConnectionError(error, usingTls) {
  const needsSecureAuth = /public key retrieval|secure connection|AUTH_SWITCH_PLUGIN|caching_sha2/i.test(`${error.code || ''} ${error.message}`);
  if (!usingTls && needsSecureAuth) {
    return new Error('The database server requires a secure connection to verify this superuser. Set DB_SSL_CA in querygrid_server.config.properties to the database server\'s CA certificate to connect over verified TLS.');
  }
  return error;
}

async function readDocbaseMetadata(connection) {
  const [schemas] = await connection.query(
    'SELECT SCHEMA_NAME AS name FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?',
    ['docbase_meta_info'],
  );
  if (schemas.length === 0) return new Map();
  const [rows] = await connection.query('SELECT docbase_name, docbase_version FROM docbase_meta_info.docbase_meta_info');
  return new Map(rows.map((row) => [row.docbase_name, row.docbase_version]));
}

function describeRole(details) {
  if (details?.admin_server === 'installed') return 'adminServer';
  if (details?.qgLS === 'configured') return 'licensing';
  if (details?.qg_client === 'installed') return 'clientServer';
  return 'none';
}

async function testDatabaseConnection(credentials) {
  let connection;
  try {
    const opened = await openConnection(credentials);
    connection = opened.connection;
    await writeInstallerLog('INFO', `Testing database server connection to ${opened.server.config.DB_HOST}:${opened.server.config.DB_PORT} with user ${opened.username}.`);
    await connection.ping();
    const metadata = await readDocbaseMetadata(connection);
    const docbases = opened.server.docbases
      .filter((docbase) => metadata.has(docbase.name))
      .map((docbase) => docbase.name);
    await writeInstallerLog('INFO', `Database server connection test succeeded; configured docbases: ${docbases.join(', ') || 'none'}.`);
    return { success: true, message: 'Successfully connected to the database server.', docbases };
  } catch (error) {
    await writeInstallerLog('ERROR', `Database server connection test failed: ${error.message}`);
    return { success: false, message: `Connection failed: ${error.message}`, docbases: [] };
  } finally {
    if (connection) await connection.end();
  }
}

// Checks every docbase in the server configuration: registered in docbase_meta_info and its schema present.
async function inspectDocbases(credentials) {
  let connection;
  try {
    const opened = await openConnection(credentials);
    connection = opened.connection;
    const metadata = await readDocbaseMetadata(connection);
    const serverInfo = await readQgServerInfo();
    const docbases = [];
    for (const docbase of opened.server.docbases) {
      const [schemas] = await connection.query(
        'SELECT SCHEMA_NAME AS name FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?',
        [docbase.name],
      );
      docbases.push({
        name: docbase.name,
        isPrimary: docbase.isPrimary,
        version: metadata.get(docbase.name) || '',
        available: metadata.has(docbase.name) && schemas.length > 0,
        role: describeRole(serverInfo[docbase.name]),
      });
    }
    await writeInstallerLog('INFO', `Inspected docbases: ${docbases.map((d) => `${d.name}=${d.available ? 'available' : 'unavailable'}`).join(', ') || 'none'}.`);
    return { success: true, docbases };
  } catch (error) {
    await writeInstallerLog('ERROR', `Docbase inspection failed: ${error.message}`);
    return { success: false, message: error.message, docbases: [] };
  } finally {
    if (connection) await connection.end();
  }
}

module.exports = {
  testDatabaseConnection,
  inspectDocbases,
};
