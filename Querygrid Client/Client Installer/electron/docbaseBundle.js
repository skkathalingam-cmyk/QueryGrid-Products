const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

// Mirrors the QueryGrid Server docbase bundle (server\config\<docbase>\tomcat): bin/conf/logs, with clientapps
// in place of serverapps. The Client Configurator later sets clientPort and copies the client jar into clientapps.
const CLIENT_DATABASE_CONFIG_NAME = 'clientDatabaseConfig.json';
const BUNDLE_DIRECTORIES = ['bin', 'conf', 'logs', 'clientapps'];

const DB_DRIVER_INFO = {
  mysql: {
    scheme: 'mysql',
    driverClassName: 'com.mysql.cj.jdbc.Driver',
    hibernateDialect: 'org.hibernate.dialect.MySQLDialect',
  },
  postgresql: {
    scheme: 'postgresql',
    driverClassName: 'org.postgresql.Driver',
    hibernateDialect: 'org.hibernate.dialect.PostgreSQLDialect',
  },
};

function getDbDriverInfo(dbType) {
  return DB_DRIVER_INFO[(dbType || '').trim().toLowerCase()] || DB_DRIVER_INFO.mysql;
}

function asString(value) {
  return value === undefined || value === null ? '' : String(value);
}

// The database connection, system user and Admin Server port come from the docbase's serverDatabaseInfo.json.
// When that file is unavailable, the connection is rebuilt from the server configuration and the entered superuser.
function buildClientDatabaseConfig({ serverDatabaseInfo, serverConfig, docbaseName, credentials }) {
  if (serverDatabaseInfo) {
    return {
      url: asString(serverDatabaseInfo.url),
      username: asString(serverDatabaseInfo.username),
      password: asString(serverDatabaseInfo.password),
      driverClassName: asString(serverDatabaseInfo.driverClassName),
      hibernateDdlAuto: asString(serverDatabaseInfo.hibernateDdlAuto || 'update'),
      hibernateDialect: asString(serverDatabaseInfo.hibernateDialect),
      systemUsername: asString(serverDatabaseInfo.systemUsername),
      systemUserpassword: asString(serverDatabaseInfo.systemUserpassword),
      port: asString(serverDatabaseInfo.port),
      clientPort: '',
    };
  }
  const driverInfo = getDbDriverInfo(serverConfig.DB_TYPE);
  return {
    url: `jdbc:${driverInfo.scheme}://${serverConfig.DB_HOST}:${serverConfig.DB_PORT}/${docbaseName}`,
    username: asString(credentials?.username).trim(),
    password: asString(credentials?.password),
    driverClassName: driverInfo.driverClassName,
    hibernateDdlAuto: 'update',
    hibernateDialect: driverInfo.hibernateDialect,
    systemUsername: '',
    systemUserpassword: '',
    port: '',
    clientPort: '',
  };
}

function getJavaExecutableWin(javaPath) {
  return javaPath ? path.join(javaPath, 'bin', 'java.exe') : 'java';
}

function getJavaExecutableSh(javaPath) {
  return javaPath ? `${javaPath.replace(/\\/g, '/')}/bin/java` : 'java';
}

function buildStartClientBat(docbaseName, javaPath) {
  const javaExe = getJavaExecutableWin(javaPath);
  return [
    '@echo off',
    '',
    'setlocal',
    '',
    'set "QG_HOME=%~dp0.."',
    'for %%I in ("%QG_HOME%") do set "QG_HOME=%%~fI"',
    'set "QUERYGRID_DATA_PATH=%QG_HOME%\\conf"',
    '',
    'echo.',
    'echo ==========================================',
    `echo       QueryGrid Client Server - ${docbaseName}`,
    'echo ==========================================',
    'echo QG_HOME              = %QG_HOME%',
    'echo QUERYGRID_DATA_PATH  = %QUERYGRID_DATA_PATH%',
    'echo ==========================================',
    'echo.',
    '',
    `if not exist "%QUERYGRID_DATA_PATH%\\${CLIENT_DATABASE_CONFIG_NAME}" (`,
    `    echo ERROR: ${CLIENT_DATABASE_CONFIG_NAME} not found.`,
    '    echo Expected:',
    `    echo %QUERYGRID_DATA_PATH%\\${CLIENT_DATABASE_CONFIG_NAME}`,
    '    exit /b 1',
    ')',
    '',
    'cd /d "%QG_HOME%\\clientapps"',
    '',
    'if exist "%QG_HOME%\\logs\\client.pid" del /f /q "%QG_HOME%\\logs\\client.pid"',
    '',
    'for %%F in ("%QG_HOME%\\clientapps\\*.jar") do (',
    '    echo Starting %%~nxF silently...',
    `    powershell -NoProfile -WindowStyle Hidden -Command "$p = Start-Process -FilePath '${javaExe}' -ArgumentList '-jar','%%F' -WorkingDirectory '%QG_HOME%\\clientapps' -WindowStyle Hidden -RedirectStandardOutput '%QG_HOME%\\logs\\%%~nF.out.log' -RedirectStandardError '%QG_HOME%\\logs\\%%~nF.err.log' -PassThru; $p.Id | Out-File -FilePath '%QG_HOME%\\logs\\client.pid' -Append -Encoding ascii"`,
    ')',
    '',
    'endlocal',
    '',
  ].join('\r\n');
}

function buildStopClientBat(docbaseName) {
  return [
    '@echo off',
    '',
    'setlocal',
    '',
    'set "QG_HOME=%~dp0.."',
    'for %%I in ("%QG_HOME%") do set "QG_HOME=%%~fI"',
    '',
    'echo.',
    'echo ==========================================',
    `echo       Stopping QueryGrid Client Server - ${docbaseName}`,
    'echo ==========================================',
    'echo.',
    '',
    'if exist "%QG_HOME%\\logs\\client.pid" (',
    '    for /f %%P in (%QG_HOME%\\logs\\client.pid) do (',
    '        echo Stopping process %%P',
    '        taskkill /PID %%P /F >nul 2>&1',
    '    )',
    '    del /f /q "%QG_HOME%\\logs\\client.pid"',
    ') else (',
    `    echo No running client server processes found for ${docbaseName}.`,
    ')',
    '',
    'endlocal',
    '',
  ].join('\r\n');
}

function buildStartClientSh(docbaseName, javaPath) {
  const javaExe = getJavaExecutableSh(javaPath);
  return [
    '#!/bin/bash',
    'set -e',
    '',
    'QG_HOME="$(cd "$(dirname "$0")/.." && pwd)"',
    'QUERYGRID_DATA_PATH="$QG_HOME/conf"',
    'PID_FILE="$QG_HOME/logs/client.pid"',
    '',
    'echo ""',
    'echo "=========================================="',
    `echo "      QueryGrid Client Server - ${docbaseName}"`,
    'echo "=========================================="',
    'echo "QG_HOME              = $QG_HOME"',
    'echo "QUERYGRID_DATA_PATH  = $QUERYGRID_DATA_PATH"',
    'echo "=========================================="',
    'echo ""',
    '',
    `if [ ! -f "$QUERYGRID_DATA_PATH/${CLIENT_DATABASE_CONFIG_NAME}" ]; then`,
    `  echo "ERROR: ${CLIENT_DATABASE_CONFIG_NAME} not found."`,
    '  echo "Expected:"',
    `  echo "$QUERYGRID_DATA_PATH/${CLIENT_DATABASE_CONFIG_NAME}"`,
    '  exit 1',
    'fi',
    '',
    'cd "$QG_HOME/clientapps"',
    '> "$PID_FILE"',
    '',
    'for jar in "$QG_HOME"/clientapps/*.jar; do',
    '  [ -e "$jar" ] || continue',
    '  echo "Starting $(basename "$jar")..."',
    `  nohup ${javaExe} -jar "$jar" > "$QG_HOME/logs/$(basename "$jar" .jar).log" 2>&1 &`,
    '  echo $! >> "$PID_FILE"',
    'done',
    '',
  ].join('\n');
}

function buildStopClientSh(docbaseName) {
  return [
    '#!/bin/bash',
    '',
    'QG_HOME="$(cd "$(dirname "$0")/.." && pwd)"',
    'PID_FILE="$QG_HOME/logs/client.pid"',
    '',
    'echo ""',
    'echo "=========================================="',
    `echo "      Stopping QueryGrid Client Server - ${docbaseName}"`,
    'echo "=========================================="',
    'echo ""',
    '',
    'if [ -f "$PID_FILE" ]; then',
    '  while read -r pid; do',
    '    if kill -0 "$pid" 2>/dev/null; then',
    '      echo "Stopping process $pid"',
    '      kill "$pid"',
    '    fi',
    '  done < "$PID_FILE"',
    '  rm -f "$PID_FILE"',
    'else',
    `  echo "No running client server processes found for ${docbaseName}."`,
    'fi',
    '',
  ].join('\n');
}

// Relative paths (under the docbase tomcat folder) and contents of every file in the client docbase bundle.
function buildClientBundleFiles({ docbaseName, javaPath, databaseConfig }) {
  return [
    { file: path.join('bin', 'startClient.bat'), content: buildStartClientBat(docbaseName, javaPath) },
    { file: path.join('bin', 'startClient.sh'), content: buildStartClientSh(docbaseName, javaPath) },
    { file: path.join('bin', 'stopClient.bat'), content: buildStopClientBat(docbaseName) },
    { file: path.join('bin', 'stopClient.sh'), content: buildStopClientSh(docbaseName) },
    { file: path.join('conf', CLIENT_DATABASE_CONFIG_NAME), content: `${JSON.stringify(databaseConfig, null, 2)}\n` },
  ];
}

// Same lock-down as the server docbase conf folder: Administrators, SYSTEM and the installing user only.
// Best effort: returns an error message instead of failing the installation.
async function restrictConfDirectory(confDir) {
  if (process.platform !== 'win32') {
    try {
      await fs.chmod(confDir, 0o700);
      await fs.chmod(path.join(confDir, CLIENT_DATABASE_CONFIG_NAME), 0o600);
      return null;
    } catch (error) {
      return error.message;
    }
  }
  const currentUser = process.env.USERDOMAIN && process.env.USERNAME
    ? `${process.env.USERDOMAIN}\\${process.env.USERNAME}`
    : os.userInfo().username;
  try {
    await execFileAsync('icacls.exe', [
      confDir,
      '/inheritance:r',
      '/grant:r', '*S-1-5-32-544:(OI)(CI)F',
      '/grant:r', '*S-1-5-18:(OI)(CI)F',
      '/grant:r', `${currentUser}:(OI)(CI)F`,
      '/Q',
    ], { windowsHide: true });
    await execFileAsync('icacls.exe', [path.join(confDir, '*'), '/reset', '/T', '/Q'], { windowsHide: true });
    return null;
  } catch (error) {
    return error.message;
  }
}

module.exports = {
  CLIENT_DATABASE_CONFIG_NAME,
  BUNDLE_DIRECTORIES,
  buildClientDatabaseConfig,
  buildClientBundleFiles,
  restrictConfDirectory,
};
