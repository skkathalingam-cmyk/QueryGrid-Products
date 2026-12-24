const fs = require('fs/promises')
const fsSync = require('fs')
const os = require('os')
const path = require('path')
const extract = require('extract-zip')
const mysql = require('mysql2/promise')
const { execFile, spawn } = require('child_process')
const { promisify } = require('util')
const { assertNotUserWritable } = require('./fsSecurity')

const execFileAsync = promisify(execFile)

const DEFAULT_INSTALL_BASE = 'C:\\QueryGrid'

function getInstallBase() {
  const pointerPath = path.join(process.env.ProgramData || 'C:\\ProgramData', 'QueryGrid', 'installLocation.txt')
  try {
    return fsSync.readFileSync(pointerPath, 'utf8').trim() || DEFAULT_INSTALL_BASE
  } catch {
    return DEFAULT_INSTALL_BASE
  }
}

function getInstallRoot() {
  return path.join(getInstallBase(), 'product', '27.1', 'server')
}

function getConfigPath() {
  return path.join(getInstallRoot(), 'config', 'querygrid_server.config.properties')
}

function getServerInfoPath() {
  return path.join(getInstallRoot(), 'config', 'qgServerInfo.json')
}

function parseProperties(content) {
  const properties = {}
  content.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) return
    const [key, ...value] = trimmed.split('=')
    properties[key.trim()] = value.join('=').trim()
  })
  return properties
}

async function readJson(filePath, fallback = {}) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'))
  } catch {
    return fallback
  }
}

async function readInstalledConfiguration() {
  const configPath = getConfigPath()
  const config = parseProperties(await fs.readFile(configPath, 'utf8'))
  const serverInfo = await readJson(getServerInfoPath())
  return { configPath, config, serverInfo }
}

async function getDatabaseConfiguration() {
  const { configPath, config } = await readInstalledConfiguration()
  return {
    configPath,
    host: config.DB_HOST || '',
    port: config.DB_PORT || '',
    databaseType: config.DB_TYPE || '',
    serverVersion: config.SERVER_VERSION || '27.1',
  }
}

async function testDatabaseConnection(credentials) {
  const { config } = await readInstalledConfiguration()
  let connection
  try {
    connection = await mysql.createConnection({
      host: config.DB_HOST,
      port: Number(config.DB_PORT),
      user: credentials.username,
      password: credentials.password,
      connectTimeout: 10000,
    })
    await connection.query('SELECT 1')
    return { success: true, message: 'Database server connection successful.' }
  } catch (error) {
    return { success: false, message: error.message }
  } finally {
    if (connection) await connection.end()
  }
}

async function fetchSystemConfiguration(credentials) {
  const installed = await readInstalledConfiguration()
  const { config, serverInfo } = installed
  const connection = await mysql.createConnection({
    host: config.DB_HOST,
    port: Number(config.DB_PORT),
    user: credentials.username,
    password: credentials.password,
    connectTimeout: 10000,
  })

  try {
    const [records] = await connection.query(
      'SELECT docbase_name, docbase_superuser_name, docbase_version FROM docbase_meta_info.docbase_meta_info'
    )
    const docbases = records.map((record) => ({
      ...record,
      port: serverInfo[record.docbase_name]?.port ?? null,
      adminServer: serverInfo[record.docbase_name]?.admin_server || 'not installed',
      qgClient: serverInfo[record.docbase_name]?.qg_client || 'not installed',
      licensingService: serverInfo[record.docbase_name]?.qgLS === 'configured',
      lsPort: serverInfo[record.docbase_name]?.LSPort ?? null,
    }))
    return { ...installed, docbases }
  } finally {
    await connection.end()
  }
}

async function findFiles(directory, predicate) {
  const entries = await fs.readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(entries.map(async (entry) => {
    const entryPath = path.join(directory, entry.name)
    if (entry.isDirectory()) return findFiles(entryPath, predicate)
    return predicate(entryPath) ? [entryPath] : []
  }))
  return nested.flat()
}

async function inspectExtractedPackage(tempDirectory, zipPath) {
  const packageFiles = await findFiles(tempDirectory, () => true)
  const appPropertyFiles = packageFiles.filter((filePath) => path.basename(filePath).toLowerCase() === 'app.properties')
  if (appPropertyFiles.length !== 1) throw new Error('The package must contain exactly one app.properties file.')

  const packageInfo = parseProperties(await fs.readFile(appPropertyFiles[0], 'utf8'))
  if (packageInfo.PACKAGE_NAME !== 'QueryGrid Admin Server') {
    throw new Error('PACKAGE_NAME must be QueryGrid Admin Server.')
  }
  if (!packageInfo.PACKAGE_VERSION) throw new Error('PACKAGE_VERSION is missing from app.properties.')

  const { config } = await readInstalledConfiguration()
  const appServerVersion = config.SERVER_VERSION || '27.1'
  const parentVersionPattern = /^(\d+)\.(\d+)(?:\.\d+)*$/
  const appVersionMatch = appServerVersion.match(parentVersionPattern)
  const packageVersionMatch = packageInfo.PACKAGE_VERSION.match(parentVersionPattern)
  if (!appVersionMatch || !packageVersionMatch) {
    throw new Error('Server and package versions must use a numeric major.minor version format.')
  }

  const appParentVersion = `${appVersionMatch[1]}.${appVersionMatch[2]}`
  const packageParentVersion = `${packageVersionMatch[1]}.${packageVersionMatch[2]}`
  if (appParentVersion !== packageParentVersion) {
    throw new Error(`App Server version ${appServerVersion} and package version ${packageInfo.PACKAGE_VERSION} mismatch.`)
  }

  const fileNames = packageFiles.map((filePath) => path.basename(filePath))
  const adminServerJars = packageFiles.filter((filePath) => path.basename(filePath).toLowerCase() === 'adminserver.jar')
  if (adminServerJars.length !== 1) throw new Error('The package must contain exactly one adminserver.jar file.')
  const unexpectedFiles = fileNames.filter((fileName) => !['adminserver.jar', 'app.properties'].includes(fileName.toLowerCase()))
  if (unexpectedFiles.length > 0) throw new Error('The package must contain only adminserver.jar and app.properties.')

  const contents = packageFiles
    .map((filePath) => path.relative(tempDirectory, filePath).replace(/\\/g, '/'))
    .sort((first, second) => first.localeCompare(second))

  const [adminServerJarPath] = adminServerJars
  return {
    zipPath,
    packageName: path.basename(zipPath),
    packageInfo: [
      { name: 'PACKAGE_NAME', value: packageInfo.PACKAGE_NAME },
      { name: 'PACKAGE_VERSION', value: packageInfo.PACKAGE_VERSION },
    ],
    contents,
    adminServerJarPath,
  }
}

async function inspectPackage(zipPath) {
  const tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'querygrid-admin-package-'))
  try {
    await extract(zipPath, { dir: tempDirectory })
    const { adminServerJarPath, ...packageDetails } = await inspectExtractedPackage(tempDirectory, zipPath)
    return packageDetails
  } finally {
    await fs.rm(tempDirectory, { recursive: true, force: true })
  }
}

async function updateAdminServerStatus(docbaseName, status) {
  const serverInfoPath = getServerInfoPath()
  const serverInfo = await readJson(serverInfoPath)
  if (!serverInfo[docbaseName]) throw new Error(`No server information was found for ${docbaseName}.`)
  serverInfo[docbaseName].admin_server = status
  await fs.writeFile(serverInfoPath, JSON.stringify(serverInfo, null, 2), 'utf8')
}

async function findProcessesOnPort(port) {
  const numericPort = Number(port)
  if (!Number.isInteger(numericPort) || numericPort <= 0 || numericPort > 65535) return []

  const listeners = []
  if (process.platform === 'win32') {
    const { stdout } = await execFileAsync('netstat.exe', ['-ano', '-p', 'tcp'])
    for (const line of stdout.split(/\r?\n/)) {
      const columns = line.trim().split(/\s+/)
      if (columns.length < 5 || columns[0].toUpperCase() !== 'TCP' || columns[3].toUpperCase() !== 'LISTENING') continue
      const localPort = Number(columns[1].slice(columns[1].lastIndexOf(':') + 1))
      const pid = Number(columns[4])
      if (localPort === numericPort && Number.isInteger(pid) && pid > 0) listeners.push({ port: numericPort, pid })
    }
  } else {
    try {
      const { stdout } = await execFileAsync('lsof', ['-nP', `-iTCP:${numericPort}`, '-sTCP:LISTEN', '-t'])
      for (const value of stdout.split(/\s+/)) {
        const pid = Number(value)
        if (Number.isInteger(pid) && pid > 0) listeners.push({ port: numericPort, pid })
      }
    } catch (error) {
      if (error.code !== 1) throw error
    }
  }

  const uniqueListeners = [...new Map(listeners.map((listener) => [listener.pid, listener])).values()]
  return Promise.all(uniqueListeners.map(async ({ port: listenerPort, pid }) => {
    let processName = `PID ${pid}`
    try {
      const { stdout } = process.platform === 'win32'
        ? await execFileAsync('tasklist.exe', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'])
        : await execFileAsync('ps', ['-p', String(pid), '-o', 'comm='])
      processName = process.platform === 'win32'
        ? (stdout.match(/^"([^"]+)"/m)?.[1] || processName)
        : (stdout.trim() || processName)
    } catch (error) {
      if (error.code !== 'ESRCH' && error.code !== 1) throw error
    }
    return { port: listenerPort, pid, processName }
  }))
}

function getDocbasePorts(docbaseInfo) {
  return [docbaseInfo?.port, docbaseInfo?.LSPort]
    .map(Number)
    .filter((port, index, ports) => Number.isInteger(port) && port > 0 && port <= 65535 && ports.indexOf(port) === index)
}

async function findProcessesOnPorts(ports) {
  return (await Promise.all(ports.map((port) => findProcessesOnPort(port)))).flat()
}

async function getDocbasePortProcesses(docbaseName) {
  const { serverInfo } = await readInstalledConfiguration()
  return findProcessesOnPorts(getDocbasePorts(serverInfo[docbaseName]))
}

async function runDocbaseServerScript(docbaseRoot, scriptName) {
  const scriptPath = path.join(docbaseRoot, 'tomcat', 'bin', scriptName)
  await fs.access(scriptPath)
  await assertNotUserWritable([scriptPath])
  if (process.platform === 'win32') {
    await execFileAsync('cmd.exe', ['/d', '/s', '/c', `""${scriptPath}""`], {
      windowsHide: true,
      windowsVerbatimArguments: true,
    })
  } else {
    await execFileAsync('bash', [scriptPath])
  }
}

async function stopDocbasePortProcesses(docbaseName) {
  const { configPath, serverInfo } = await readInstalledConfiguration()
  const ports = getDocbasePorts(serverInfo[docbaseName])
  const docbaseRoot = path.join(path.dirname(configPath), docbaseName)
  await runDocbaseServerScript(docbaseRoot, process.platform === 'win32' ? 'stopServer.bat' : 'stopServer.sh')
  const listeners = await findProcessesOnPorts(ports)
  for (const pid of new Set(listeners.map((listener) => listener.pid))) {
    if (process.platform === 'win32') {
      try {
        await execFileAsync('taskkill.exe', ['/PID', String(pid), '/T', '/F'])
      } catch (error) {
        const remaining = await findProcessesOnPorts(ports)
        if (remaining.some((listener) => listener.pid === pid)) {
          throw new Error(`Could not stop process ${pid}: ${error.message}`)
        }
      }
    } else {
      try {
        process.kill(pid, 'SIGTERM')
      } catch (error) {
        if (error.code !== 'ESRCH') throw error
      }
    }
  }

  await new Promise((resolve) => setTimeout(resolve, 750))
  let remaining = await findProcessesOnPorts(ports)
  if (process.platform !== 'win32' && remaining.length > 0) {
    for (const pid of new Set(remaining.map((listener) => listener.pid))) {
      try {
        process.kill(pid, 'SIGKILL')
      } catch (error) {
        if (error.code !== 'ESRCH') throw error
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
    remaining = await findProcessesOnPorts(ports)
  }

  if (remaining.length > 0) {
    const details = remaining.map(({ port: listenerPort, pid }) => `port ${listenerPort} (PID ${pid})`).join(', ')
    throw new Error(`Could not stop all applications using the configured ports: ${details}.`)
  }
}

async function installAdminServer(zipPath, docbaseName, onProgress) {
  if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(docbaseName)) throw new Error('The selected docbase name is invalid.')
  const tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'querygrid-admin-install-'))
  try {
    onProgress(15, 'Preparing installation...', `Preparing Admin Server for ${docbaseName}.`)
    const { serverInfo: currentServerInfo } = await readInstalledConfiguration()
    if (currentServerInfo[docbaseName]?.qgLS === 'configured') {
      throw new Error(`Docbase ${docbaseName} is dedicated to the Licensing Service. Install Admin Server on a different docbase.`)
    }
    await extract(zipPath, { dir: tempDirectory })
    const { adminServerJarPath } = await inspectExtractedPackage(tempDirectory, zipPath)
    const { configPath } = await readInstalledConfiguration()
    const docbaseRoot = path.join(path.dirname(configPath), docbaseName)
    const serverappsDirectory = path.join(docbaseRoot, 'tomcat', 'serverapps')
    const jarDestination = path.join(serverappsDirectory, 'adminserver.jar')

    onProgress(45, 'Copying Admin Server...', `Copying adminserver.jar to ${serverappsDirectory}.`)
    await replaceAdminServerFiles({
      docbaseRoot,
      newJarPath: adminServerJarPath,
      beforeCommit: async () => {
        onProgress(80, 'Updating server configuration...', 'Updating qgServerInfo.json.')
        await updateAdminServerStatus(docbaseName, 'installed')
      },
    })
    onProgress(100, 'Admin Server installation completed successfully.', `Admin Server is installed for ${docbaseName}.`)
    return { success: true, jarDestination }
  } finally {
    await fs.rm(tempDirectory, { recursive: true, force: true })
  }
}

async function exists(targetPath) {
  try {
    await fs.access(targetPath)
    return true
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}

// Swaps the docbase's Admin Server files (adminserver.jar and the admin_server folder) as one unit: the current
// files are renamed to .bak, the new jar (if any) is copied in and beforeCommit runs; on success the backups are
// deleted, on failure the new files are removed and the backups renamed back.
async function replaceAdminServerFiles({ docbaseRoot, newJarPath, beforeCommit = async () => {}, log = console.error }) {
  const jarPath = path.join(docbaseRoot, 'tomcat', 'serverapps', 'adminserver.jar')
  const targets = [jarPath, path.join(docbaseRoot, 'admin_server')]
  const backedUp = []

  const restore = async () => {
    for (const target of [...targets].reverse()) {
      try {
        await fs.rm(target, { recursive: true, force: true })
        if (backedUp.includes(target)) await fs.rename(`${target}.bak`, target)
        log(`Rollback: restored ${target}.`)
      } catch (error) {
        log(`Rollback step failed for ${target}: ${error.message}`)
      }
    }
  }

  try {
    for (const target of targets) {
      if (!(await exists(target))) continue
      await fs.rm(`${target}.bak`, { recursive: true, force: true })
      await fs.rename(target, `${target}.bak`)
      backedUp.push(target)
    }
    if (newJarPath) {
      await fs.mkdir(path.dirname(jarPath), { recursive: true })
      await fs.copyFile(newJarPath, jarPath)
    }
    await beforeCommit()
  } catch (error) {
    await restore()
    throw error
  }

  for (const target of backedUp) {
    try {
      await fs.rm(`${target}.bak`, { recursive: true, force: true })
    } catch (error) {
      log(`Could not delete backup ${target}.bak: ${error.message}`)
    }
  }
}

async function uninstallAdminServer(docbaseName, onProgress) {
  if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(docbaseName)) throw new Error('The selected docbase name is invalid.')
  const { configPath, config, serverInfo } = await readInstalledConfiguration()
  if (serverInfo[docbaseName]?.qgLS === 'configured') {
    throw new Error(`Docbase ${docbaseName} is dedicated to the Licensing Service and has no Admin Server to remove.`)
  }
  const docbaseRoot = path.join(path.dirname(configPath), docbaseName)
  const tomcatRoot = path.join(docbaseRoot, 'tomcat')
  const destination = path.join(tomcatRoot, 'serverapps', 'adminserver.jar')
  await fs.access(destination)
  const javaExecutable = getJavaExecutable(config.JAVA_PATH)
  if (path.isAbsolute(javaExecutable)) await assertNotUserWritable([javaExecutable])
  await assertNotUserWritable([destination])

  onProgress(10, 'Stopping QueryGrid services...', `Stopping services for ${docbaseName}.`)
  await stopDocbasePortProcesses(docbaseName)

  onProgress(30, 'Dropping Admin Server objects...', 'Running only adminserver.jar with a one-off schema drop; other server applications are not started.')
  const logPath = path.join(tomcatRoot, 'logs', 'adminserver-uninstall.log')
  await fs.mkdir(path.dirname(logPath), { recursive: true })
  const result = await runAdminServerSchemaDrop({
    javaExecutable,
    jarPath: destination,
    logPath,
  })
  onProgress(70, 'Admin Server objects dropped.', `Schema drop finished (${result.reason}). Output saved to ${logPath}.`)

  // Reached only after a successful schema drop. Files are removed and the status updated together, so a failed
  // status update leaves adminserver.jar in place and qgServerInfo.json still saying "installed".
  onProgress(85, 'Removing Admin Server files...', `Removing Admin Server files for ${docbaseName}.`)
  await replaceAdminServerFiles({
    docbaseRoot,
    beforeCommit: async () => {
      onProgress(95, 'Updating server configuration...', 'Updating qgServerInfo.json.')
      await updateAdminServerStatus(docbaseName, 'not installed')
    },
  })
  onProgress(100, 'Admin Server removal completed successfully.', `Admin Server was removed from ${docbaseName}.`)
  return { success: true }
}

function getJavaExecutable(javaPath) {
  if (!javaPath) return 'java'
  return path.join(javaPath, 'bin', process.platform === 'win32' ? 'java.exe' : 'java')
}

// Arguments override serverDatabaseInfo.json for this run only: drop the Admin Server schema, listen on a
// random port so a live docbase port is never contended, and skip the system-user seeding that would
// otherwise query the tables that were just dropped.
function buildSchemaDropArguments(jarPath) {
  return [
    '-jar', jarPath,
    '--spring.jpa.hibernate.ddl-auto=drop',
    '--server.port=0',
    '--system.user.name=',
    '--system.user.password=',
    '--adminserver.console.enabled=false',
  ]
}

function runAdminServerSchemaDrop({ javaExecutable, jarPath, logPath, timeoutMs = 180000, spawnProcess = spawn }) {
  return new Promise((resolve, reject) => {
    let settled = false
    let output = ''
    const logStream = fsSync.createWriteStream(logPath, { flags: 'w' })
    const child = spawnProcess(javaExecutable, buildSchemaDropArguments(jarPath), {
      cwd: path.dirname(jarPath),
      windowsHide: true,
    })

    const finish = (error, value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      const done = () => {
        logStream.end()
        if (error) reject(error)
        else resolve(value)
      }
      // Wait for the JVM to exit so the jar is no longer locked when the caller deletes it.
      if (child.exitCode === null && !child.killed) {
        child.once('exit', done)
        child.kill()
      } else {
        done()
      }
    }

    const onData = (chunk) => {
      const text = chunk.toString()
      logStream.write(text)
      output = (output + text).slice(-20000)
      if (/Started \S+ in [\d.]+ seconds/.test(output)) finish(null, { reason: 'application started after dropping the schema' })
    }

    child.stdout?.on('data', onData)
    child.stderr?.on('data', onData)
    child.once('error', (error) => finish(new Error(`Could not start Java for the schema drop: ${error.message}`)))
    child.once('exit', (code) => {
      if (code === 0) finish(null, { reason: 'application exited normally' })
      else finish(new Error(`The Admin Server schema drop failed (exit code ${code}). See ${logPath} for details.`))
    })
    const timer = setTimeout(() => {
      finish(new Error(`The Admin Server schema drop did not finish within ${Math.round(timeoutMs / 1000)} seconds. See ${logPath} for details.`))
    }, timeoutMs)
  })
}

module.exports = {
  fetchSystemConfiguration,
  getDatabaseConfiguration,
  inspectPackage,
  installAdminServer,
  testDatabaseConnection,
  getDocbasePortProcesses,
  stopDocbasePortProcesses,
  uninstallAdminServer,
  getDocbasePorts,
  buildSchemaDropArguments,
  runAdminServerSchemaDrop,
  replaceAdminServerFiles,
}