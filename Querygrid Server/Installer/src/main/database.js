const mysql = require('mysql2/promise');
const { writeInstallerLog } = require('./logger');
const { dropDatabase } = require('./rollback');

const wait = (duration) => new Promise((resolve) => setTimeout(resolve, duration));

function sendInstallationProgress(event, progress, status, log) {
  event.sender.send('installation-progress', { progress, status, log });
}

// onCreated runs as soon as this call has created docbase_meta_info, so a failed install can drop it again.
async function setupDocbaseDatabase(event, database, { onCreated } = {}) {
  let connection;

  try {
    sendInstallationProgress(event, 77, 'Executing SQL Commands...', 'Initializing metadata database.');
    await wait(500);

    connection = await mysql.createConnection({
      host: database.host.trim(),
      port: Number(database.port),
      user: database.username.trim(),
      password: database.password,
      connectTimeout: 10000,
    });

    const databases = await connection.query(`SHOW DATABASES LIKE 'docbase_meta_info'`);

    if (databases[0].length > 0) {
      await writeInstallerLog('INFO', 'Database docbase_meta_info already exists. Skipping database creation.');
      sendInstallationProgress(event, 82, 'Database Exists', 'Database docbase_meta_info exists. Skipping Executing SQL Commands.');
      await wait(2500);
      return { success: true, created: false };
    }

    await writeInstallerLog('INFO', 'Creating database docbase_meta_info.');
    await connection.query('CREATE DATABASE docbase_meta_info');
    if (onCreated) onCreated();
    await writeInstallerLog('INFO', 'Database docbase_meta_info created successfully.');

    sendInstallationProgress(event, 80, 'Executing SQL Commands...', 'Created database docbase_meta_info.');
    await wait(1500);

    await connection.query('USE docbase_meta_info');
    const createTableSQL = `
      CREATE TABLE docbase_meta_info (
        id INT AUTO_INCREMENT PRIMARY KEY,
        docbase_name VARCHAR(255),
        docbase_superuser_name VARCHAR(255),
        docbase_superuser_password VARCHAR(255),
        docbase_version VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `;

    await connection.query(createTableSQL);
    await writeInstallerLog('INFO', 'Table docbase_meta_info created successfully.');

    sendInstallationProgress(event, 83, 'Executing SQL Commands...', 'Created table structure.');
    await wait(1500);

    const grantSQL = `GRANT ALL PRIVILEGES ON docbase_meta_info.* TO '${database.username.trim()}'@'%' WITH GRANT OPTION`;
    await connection.query(grantSQL);
    await writeInstallerLog('INFO', `Granted all privileges on docbase_meta_info to user ${database.username.trim()}.`);

    await connection.query('FLUSH PRIVILEGES');
    await writeInstallerLog('INFO', 'Flushed MySQL privileges.');

    sendInstallationProgress(event, 85, 'Executing SQL Commands...', 'Granted database privileges.');
    await wait(1500);

    return { success: true, created: true };
  } catch (error) {
    await writeInstallerLog('ERROR', `Database setup failed: ${error.message}`);
    throw error;
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

async function dropMetadataDatabase(database) {
  const connection = await mysql.createConnection({
    host: database.host.trim(),
    port: Number(database.port),
    user: database.username.trim(),
    password: database.password,
    connectTimeout: 10000,
  });
  try {
    await dropDatabase(connection, 'docbase_meta_info');
  } finally {
    await connection.end();
  }
}

async function testMySQLConnection(host, port, username, password) {
  let connection;

  try {
    await writeInstallerLog('INFO', `Testing MySQL connection to ${host.trim()}:${port} with user ${username.trim()}.`);
    connection = await mysql.createConnection({
      host: host.trim(),
      port: Number(port),
      user: username.trim(),
      password,
      connectTimeout: 10000,
    });
    await connection.ping();
    await writeInstallerLog('INFO', 'MySQL connection test completed successfully.');
    return { success: true, message: 'Successfully connected to the MySQL server.' };
  } catch (error) {
    await writeInstallerLog('ERROR', `MySQL connection test failed: ${error.message}`);
    return { success: false, message: `Connection failed: ${error.message}` };
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

module.exports = {
  setupDocbaseDatabase,
  dropMetadataDatabase,
  testMySQLConnection,
  sendInstallationProgress,
  wait,
};
