const mysql = require('mysql2/promise');
const { safeStorage } = require('electron');
const fs = require('fs/promises');
const path = require('path');
const { writeConfigureLog } = require('./logger');
const { createDocbaseBundle, removeDocbaseBundle, getTomcatRoot, isValidDocbaseIdentifier } = require('./docbaseBundle');
const { readServerConfig, readQgServerInfo, markDocbaseLicensingConfigured, validateLicensingTarget } = require('./configStore');

const DEFAULT_LS_PORT = 8443;

const wait = (duration) => new Promise((resolve) => setTimeout(resolve, duration));

function sendConfigurationProgress(event, progress, status, log) {
  event.sender.send('configuration-progress', { progress, status, log });
}

async function testDatabaseServerConnection(host, port, username, password, log = writeConfigureLog) {
  let connection;

  try {
    await log('INFO', `Testing database server connection to ${host.trim()}:${port} with user ${username.trim()}.`);
    connection = await mysql.createConnection({
      host: host.trim(),
      port: Number(port),
      user: username.trim(),
      password,
      connectTimeout: 10000,
    });
    await connection.ping();
    await log('INFO', 'Database server connection test completed successfully.');
    return { success: true, message: 'Successfully connected to the database server.' };
  } catch (error) {
    await log('ERROR', `Database server connection test failed: ${error.message}`);
    return { success: false, message: `Connection failed: ${error.message}` };
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

async function fetchDocbaseRecords(host, port, username, password) {
  let connection;

  try {
    connection = await mysql.createConnection({
      host: host.trim(),
      port: Number(port),
      user: username.trim(),
      password,
      connectTimeout: 10000,
    });

    const databases = await connection.query(`SHOW DATABASES LIKE 'docbase_meta_info'`);
    if (databases[0].length === 0) {
      return [];
    }

    const [rows] = await connection.query(
      'SELECT docbase_name, docbase_superuser_name, docbase_version FROM docbase_meta_info.docbase_meta_info'
    );
    return rows;
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

// Executes the docbase creation SQL one command at a time, reporting progress as it goes.
async function createDocbase(event, params) {
  const { host, port, username, password, docbaseName, docbaseSuperuserName, docbaseSuperuserPassword, docbaseVersion, serverPort, dbType } = params;
  let connection;

  if (!isValidDocbaseIdentifier(docbaseName)) {
    throw new Error('Docbase name must start with a letter and contain only letters, numbers, and underscores.');
  }
  if (!isValidDocbaseIdentifier(docbaseSuperuserName)) {
    throw new Error('Docbase superuser name must start with a letter and contain only letters, numbers, and underscores.');
  }

  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Operating system credential encryption is unavailable. The docbase superuser password cannot be stored securely.');
  }

  try {
    sendConfigurationProgress(event, 10, 'Executing SQL Commands...', `Connecting to database server ${host}:${port}.`);
    await writeConfigureLog('INFO', `Starting docbase creation for ${docbaseName}.`);

    connection = await mysql.createConnection({
      host: host.trim(),
      port: Number(port),
      user: username.trim(),
      password,
      connectTimeout: 10000,
    });
    await wait(3000);

    sendConfigurationProgress(event, 30, 'Executing SQL Commands...', `Creating docbase database ${docbaseName}.`);
    await connection.query(`CREATE DATABASE \`${docbaseName}\``);
    await writeConfigureLog('INFO', `Database ${docbaseName} created successfully.`);
    await wait(6000);

    sendConfigurationProgress(event, 55, 'Executing SQL Commands...', `Granting administrative privileges on ${docbaseName}.`);
    // The docbase superuser is the connected server superuser, so grant to the exact existing account
    // (user@host) rather than '<user>'@'%', which MySQL 8 rejects when that account doesn't exist.
    const [[{ account }]] = await connection.query('SELECT CURRENT_USER() AS account');
    const separatorIndex = account.lastIndexOf('@');
    const accountUser = account.slice(0, separatorIndex);
    const accountHost = account.slice(separatorIndex + 1);
    await connection.query(`GRANT ALL PRIVILEGES ON \`${docbaseName}\`.* TO ?@? WITH GRANT OPTION`, [accountUser, accountHost]);
    await connection.query('FLUSH PRIVILEGES');
    await writeConfigureLog('INFO', `Granted all privileges on ${docbaseName} to account ${accountUser}@${accountHost}.`);
    await wait(6000);

    sendConfigurationProgress(event, 75, 'Executing SQL Commands...', 'Updating docbase metadata repository.');
    const encryptedPassword = `${safeStorage.encryptString(docbaseSuperuserPassword).toString('base64')}`;
    await connection.query(
      'INSERT INTO docbase_meta_info.docbase_meta_info (docbase_name, docbase_superuser_name, docbase_superuser_password, docbase_version) VALUES (?, ?, ?, ?)',
      [docbaseName, docbaseSuperuserName, encryptedPassword, docbaseVersion]
    );
    await writeConfigureLog('INFO', `Recorded docbase ${docbaseName} metadata in docbase_meta_info.`);
    await wait(6000);

    sendConfigurationProgress(event, 85, 'Creating docbase Tomcat bundle...', `Creating docbase folder and Tomcat bundle for ${docbaseName}.`);
    const { config: serverConfig } = await readServerConfig();
    const { tomcatRoot, systemCredentials, aclError } = await createDocbaseBundle({ host, port, serverPort, docbaseName, docbaseSuperuserName, docbaseSuperuserPassword, dbType, javaPath: serverConfig.JAVA_PATH });
    await writeConfigureLog('INFO', `Created docbase Tomcat bundle at ${tomcatRoot}.`);
    if (aclError) {
      await writeConfigureLog('WARN', `Could not restrict access to ${tomcatRoot}\\conf: ${aclError}`);
      sendConfigurationProgress(event, 88, 'Creating docbase Tomcat bundle...', `Warning: could not restrict access to the conf folder (${aclError}).`);
    } else {
      await writeConfigureLog('INFO', `Restricted ${tomcatRoot}\\conf to Administrators, SYSTEM and the installing user.`);
    }
    await wait(2000);

    return { success: true, systemCredentials };
  } catch (error) {
    await writeConfigureLog('ERROR', `Docbase creation failed: ${error.message}`);
    throw error;
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

async function removeDocbase(event, params) {
  const { host, port, username, password, docbaseName, docbaseSuperuserName, docbaseSuperuserPassword } = params;
  let authConnection;
  let connection;

  if (!isValidDocbaseIdentifier(docbaseName)) {
    throw new Error('Docbase name must start with a letter and contain only letters, numbers, and underscores.');
  }

  try {
    sendConfigurationProgress(event, 10, 'Authenticating docbase credentials...', `Verifying superuser credentials for docbase ${docbaseName}.`);
    await writeConfigureLog('INFO', `Authenticating docbase-level credentials for ${docbaseName}.`);

    try {
      authConnection = await mysql.createConnection({
        host: host.trim(),
        port: Number(port),
        user: docbaseSuperuserName.trim(),
        password: docbaseSuperuserPassword,
        database: docbaseName,
        connectTimeout: 10000,
      });
      await authConnection.ping();
    } catch (authError) {
      throw new Error(`Docbase authentication failed: ${authError.message}`);
    }

    await writeConfigureLog('INFO', `Docbase-level authentication succeeded for ${docbaseName}.`);
    await wait(2000);

    sendConfigurationProgress(event, 25, 'Executing SQL Commands...', `Connecting to database server ${host}:${port}.`);
    await writeConfigureLog('INFO', `Starting docbase removal for ${docbaseName}.`);

    connection = await mysql.createConnection({
      host: host.trim(),
      port: Number(port),
      user: username.trim(),
      password,
      connectTimeout: 10000,
    });
    await wait(3000);

    sendConfigurationProgress(event, 40, 'Executing SQL Commands...', `Dropping docbase database ${docbaseName}.`);
    await connection.query(`DROP DATABASE \`${docbaseName}\``);
    await writeConfigureLog('INFO', `Database ${docbaseName} dropped successfully.`);
    await wait(6000);

    sendConfigurationProgress(event, 70, 'Executing SQL Commands...', 'Updating docbase metadata repository.');
    await connection.query('DELETE FROM docbase_meta_info.docbase_meta_info WHERE docbase_name = ?', [docbaseName]);
    await writeConfigureLog('INFO', `Removed docbase ${docbaseName} metadata from docbase_meta_info.`);
    await wait(6000);

    sendConfigurationProgress(event, 85, 'Removing docbase Tomcat bundle...', `Deleting docbase folder for ${docbaseName}.`);
    const removedRoot = await removeDocbaseBundle(docbaseName);
    await writeConfigureLog('INFO', `Deleted docbase folder at ${removedRoot}.`);
    await wait(2000);

    return { success: true };
  } catch (error) {
    await writeConfigureLog('ERROR', `Docbase removal failed: ${error.message}`);
    throw error;
  } finally {
    if (authConnection) {
      await authConnection.end();
    }
    if (connection) {
      await connection.end();
    }
  }
}

async function configureLicensingService(event, params) {
  const { host, port, username, password, docbaseName } = params;
  let metadataConnection;
  let docbaseConnection;
  const lsPort = Number(params.lsPort ?? DEFAULT_LS_PORT);

  if (!isValidDocbaseIdentifier(docbaseName)) {
    throw new Error('Docbase name must start with a letter and contain only letters, numbers, and underscores.');
  }
  const targetError = validateLicensingTarget(await readQgServerInfo(), docbaseName, lsPort);
  if (targetError) {
    throw new Error(targetError);
  }
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Operating system credential encryption is unavailable.');
  }

  try {
    sendConfigurationProgress(event, 10, 'Reading docbase credentials...', `Loading administrator credentials for ${docbaseName}.`);
    metadataConnection = await mysql.createConnection({
      host: host.trim(),
      port: Number(port),
      user: username.trim(),
      password,
      connectTimeout: 10000,
    });
    const [records] = await metadataConnection.query(
      'SELECT docbase_superuser_name, docbase_superuser_password FROM docbase_meta_info.docbase_meta_info WHERE docbase_name = ?',
      [docbaseName]
    );
    const record = records[0];
    if (!record?.docbase_superuser_name || !record.docbase_superuser_password) {
      throw new Error(`Administrator credentials for docbase ${docbaseName} were not found.`);
    }

    const encryptedPassword = String(record.docbase_superuser_password);
    const docbasePassword = safeStorage.decryptString(Buffer.from(encryptedPassword, 'base64'));

    sendConfigurationProgress(event, 30, 'Connecting to docbase...', `Authenticating to ${docbaseName} as its administrator.`);
    docbaseConnection = await mysql.createConnection({
      host: host.trim(),
      port: Number(port),
      user: record.docbase_superuser_name,
      password: docbasePassword,
      database: docbaseName,
      connectTimeout: 10000,
    });
    await docbaseConnection.ping();

    const docbaseServerInfo = await readQgServerInfo();
    if (!docbaseServerInfo[docbaseName]) {
      throw new Error(`QueryGrid Server information for docbase ${docbaseName} was not found.`);
    }

    const databaseInfoPath = path.join(getTomcatRoot(docbaseName), 'conf', 'serverDatabaseInfo.json');
    const databaseInfo = JSON.parse(await fs.readFile(databaseInfoPath, 'utf8'));
    databaseInfo.LSPort = lsPort;
    const updatedDatabaseInfo = JSON.stringify(databaseInfo, null, 2);

    const [tables] = await docbaseConnection.query(
      'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = \'BASE TABLE\'',
      [docbaseName]
    );
    sendConfigurationProgress(event, 50, 'Clearing repository objects...', `Deleting records from ${tables.length} repository tables.`);
    await docbaseConnection.query('SET FOREIGN_KEY_CHECKS = 0');
    await docbaseConnection.beginTransaction();
    try {
      for (const table of tables) {
        await docbaseConnection.query(
          `DELETE FROM ${docbaseConnection.escapeId(docbaseName)}.${docbaseConnection.escapeId(table.TABLE_NAME)}`
        );
      }
      await docbaseConnection.commit();
    } catch (error) {
      await docbaseConnection.rollback();
      throw error;
    } finally {
      await docbaseConnection.query('SET FOREIGN_KEY_CHECKS = 1');
    }

    sendConfigurationProgress(event, 85, 'Updating Licensing Service configuration...', 'Updating serverDatabaseInfo.json and qgServerInfo.json.');
    await fs.writeFile(databaseInfoPath, updatedDatabaseInfo, 'utf8');
    await markDocbaseLicensingConfigured(docbaseName, lsPort);
    await writeConfigureLog('INFO', `Configured Licensing Service for docbase ${docbaseName} and cleared its repository records.`);
    return { success: true };
  } catch (error) {
    await writeConfigureLog('ERROR', `Licensing Service configuration failed for ${docbaseName}: ${error.message}`);
    throw error;
  } finally {
    if (docbaseConnection) {
      await docbaseConnection.end();
    }
    if (metadataConnection) {
      await metadataConnection.end();
    }
  }
}

module.exports = {
  testDatabaseServerConnection,
  fetchDocbaseRecords,
  createDocbase,
  removeDocbase,
  configureLicensingService,
  sendConfigurationProgress,
};
