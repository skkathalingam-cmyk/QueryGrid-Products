const fs = require('fs/promises');
const path = require('path');
const { getInstallRoot } = require('./configStore');

function getDocbaseRoot(docbaseName) {
  return path.join(getInstallRoot(), 'config', docbaseName);
}

function getTomcatRoot(docbaseName) {
  return path.join(getDocbaseRoot(docbaseName), 'tomcat');
}

// Restricts docbase names to safe filesystem/SQL identifiers (no path traversal, quoting, or injection characters).
function isValidDocbaseIdentifier(docbaseName) {
  return typeof docbaseName === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(docbaseName);
}

function getJavaExecutableWin(javaPath) {
  return javaPath ? path.join(javaPath, 'bin', 'java.exe') : 'java';
}

function getJavaExecutableSh(javaPath) {
  return javaPath ? `${javaPath.replace(/\\/g, '/')}/bin/java` : 'java';
}

function buildStartServerBat(docbaseName, javaPath) {
  const javaExe = getJavaExecutableWin(javaPath);
  return [
    '@echo off',
    '',
    'setlocal',
    '',
    'REM =========================================================',
    'REM QueryGrid Server Root',
    'REM =========================================================',
    '',
    'set "QG_HOME=%~dp0.."',
    '',
    'REM Normalize the path',
    'for %%I in ("%QG_HOME%") do set "QG_HOME=%%~fI"',
    '',
    'REM =========================================================',
    'REM Dynamic configuration path',
    'REM =========================================================',
    '',
    'set "QUERYGRID_DATA_PATH=%QG_HOME%\\conf"',
    '',
    'REM =========================================================',
    'REM Server information',
    'REM =========================================================',
    '',
    'echo.',
    'echo ==========================================',
    `echo       QueryGrid Admin Server - ${docbaseName}`,
    'echo ==========================================',
    'echo QG_HOME              = %QG_HOME%',
    'echo QUERYGRID_DATA_PATH  = %QUERYGRID_DATA_PATH%',
    'echo ==========================================',
    'echo.',
    '',
    'REM =========================================================',
    'REM Validate configuration',
    'REM =========================================================',
    '',
    'if not exist "%QUERYGRID_DATA_PATH%\\serverDatabaseInfo.json" (',
    '    echo ERROR: serverDatabaseInfo.json not found.',
    '    echo Expected:',
    '    echo %QUERYGRID_DATA_PATH%\\serverDatabaseInfo.json',
    '    exit /b 1',
    ')',
    '',
    'REM =========================================================',
    'REM Start server',
    'REM =========================================================',
    '',
    'cd /d "%QG_HOME%\\serverapps"',
    '',
    'if exist "%QG_HOME%\\logs\\server.pid" del /f /q "%QG_HOME%\\logs\\server.pid"',
    '',
    'for %%F in ("%QG_HOME%\\serverapps\\*.jar") do (',
    '    echo Starting %%~nxF silently...',
    `    powershell -NoProfile -WindowStyle Hidden -Command "$p = Start-Process -FilePath '${javaExe}' -ArgumentList '-jar','%%F' -WorkingDirectory '%QG_HOME%\\serverapps' -WindowStyle Hidden -RedirectStandardOutput '%QG_HOME%\\logs\\%%~nF.out.log' -RedirectStandardError '%QG_HOME%\\logs\\%%~nF.err.log' -PassThru; $p.Id | Out-File -FilePath '%QG_HOME%\\logs\\server.pid' -Append -Encoding ascii"`,
    ')',
    '',
    'endlocal',
    '',
  ].join('\r\n');
}

function buildStopServerBat(docbaseName) {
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
    `echo       Stopping QueryGrid Admin Server - ${docbaseName}`,
    'echo ==========================================',
    'echo.',
    '',
    'if exist "%QG_HOME%\\logs\\server.pid" (',
    '    for /f %%P in (%QG_HOME%\\logs\\server.pid) do (',
    '        echo Stopping process %%P',
    '        taskkill /PID %%P /F >nul 2>&1',
    '    )',
    '    del /f /q "%QG_HOME%\\logs\\server.pid"',
    ') else (',
    `    echo No running server processes found for ${docbaseName}.`,
    ')',
    '',
    'endlocal',
    '',
  ].join('\r\n');
}

function buildStartServerSh(docbaseName, javaPath) {
  const javaExe = getJavaExecutableSh(javaPath);
  return [
    '#!/bin/bash',
    'set -e',
    '',
    '# =========================================================',
    '# QueryGrid Server Root',
    '# =========================================================',
    '',
    'QG_HOME="$(cd "$(dirname "$0")/.." && pwd)"',
    'QUERYGRID_DATA_PATH="$QG_HOME/conf"',
    'PID_FILE="$QG_HOME/logs/server.pid"',
    '',
    'echo ""',
    'echo "=========================================="',
    `echo "      QueryGrid Admin Server - ${docbaseName}"`,
    'echo "=========================================="',
    'echo "QG_HOME              = $QG_HOME"',
    'echo "QUERYGRID_DATA_PATH  = $QUERYGRID_DATA_PATH"',
    'echo "=========================================="',
    'echo ""',
    '',
    'if [ ! -f "$QUERYGRID_DATA_PATH/serverDatabaseInfo.json" ]; then',
    '  echo "ERROR: serverDatabaseInfo.json not found."',
    '  echo "Expected:"',
    '  echo "$QUERYGRID_DATA_PATH/serverDatabaseInfo.json"',
    '  exit 1',
    'fi',
    '',
    'cd "$QG_HOME/serverapps"',
    '> "$PID_FILE"',
    '',
    'for jar in "$QG_HOME"/serverapps/*.jar; do',
    '  [ -e "$jar" ] || continue',
    '  echo "Starting $(basename "$jar")..."',
    `  nohup ${javaExe} -jar "$jar" > "$QG_HOME/logs/$(basename "$jar" .jar).log" 2>&1 &`,
    '  echo $! >> "$PID_FILE"',
    'done',
    '',
  ].join('\n');
}

function buildStopServerSh(docbaseName) {
  return [
    '#!/bin/bash',
    '',
    'QG_HOME="$(cd "$(dirname "$0")/.." && pwd)"',
    'PID_FILE="$QG_HOME/logs/server.pid"',
    '',
    'echo ""',
    'echo "=========================================="',
    `echo "      Stopping QueryGrid Admin Server - ${docbaseName}"`,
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
    `  echo "No running server processes found for ${docbaseName}."`,
    'fi',
    '',
  ].join('\n');
}

// Maps the database server type configured by the installer to the matching JDBC/Hibernate settings.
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

function buildServerDatabaseInfoJson({ host, port, serverPort, docbaseName, docbaseSuperuserName, docbaseSuperuserPassword, dbType }) {
  const driverInfo = getDbDriverInfo(dbType);
  const info = {
    url: `jdbc:${driverInfo.scheme}://${host}:${port}/${docbaseName}`,
    username: docbaseSuperuserName,
    password: docbaseSuperuserPassword,
    driverClassName: driverInfo.driverClassName,
    hibernateDdlAuto: 'update',
    hibernateDialect: driverInfo.hibernateDialect,
    systemUsername: 'admin',
    systemUserpassword: 'admin123',
    port: serverPort,
  };
  return JSON.stringify(info, null, 2);
}

// Creates the docbase folder with its custom Tomcat bundle (bin/conf/logs/serverapps).
async function createDocbaseBundle({ host, port, serverPort, docbaseName, docbaseSuperuserName, docbaseSuperuserPassword, dbType, javaPath }) {
  if (!isValidDocbaseIdentifier(docbaseName)) {
    throw new Error(`Invalid docbase name: ${docbaseName}`);
  }

  const tomcatRoot = getTomcatRoot(docbaseName);
  const binDir = path.join(tomcatRoot, 'bin');
  const confDir = path.join(tomcatRoot, 'conf');
  const logsDir = path.join(tomcatRoot, 'logs');
  const serverappsDir = path.join(tomcatRoot, 'serverapps');

  await fs.mkdir(binDir, { recursive: true });
  await fs.mkdir(confDir, { recursive: true });
  await fs.mkdir(logsDir, { recursive: true });
  await fs.mkdir(serverappsDir, { recursive: true });

  await fs.writeFile(path.join(binDir, 'startServer.bat'), buildStartServerBat(docbaseName, javaPath), 'utf8');
  await fs.writeFile(path.join(binDir, 'startServer.sh'), buildStartServerSh(docbaseName, javaPath), 'utf8');
  await fs.writeFile(path.join(binDir, 'stopServer.bat'), buildStopServerBat(docbaseName), 'utf8');
  await fs.writeFile(path.join(binDir, 'stopServer.sh'), buildStopServerSh(docbaseName), 'utf8');

  await fs.writeFile(
    path.join(confDir, 'serverDatabaseInfo.json'),
    buildServerDatabaseInfoJson({ host, port, serverPort, docbaseName, docbaseSuperuserName, docbaseSuperuserPassword, dbType }),
    'utf8'
  );

  return tomcatRoot;
}

async function removeDocbaseBundle(docbaseName) {
  const docbaseRoot = getDocbaseRoot(docbaseName);
  await fs.rm(docbaseRoot, { recursive: true, force: true });
  return docbaseRoot;
}

module.exports = {
  getDocbaseRoot,
  getTomcatRoot,
  isValidDocbaseIdentifier,
  createDocbaseBundle,
  removeDocbaseBundle,
};
