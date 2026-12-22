const fs = require('fs/promises')
const fsSync = require('fs')
const os = require('os')
const path = require('path')
const extract = require('extract-zip')
const mysql = require('mysql2/promise')
const net = require('net')
const { execFile } = require('child_process')
const { promisify } = require('util')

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
  return path.join(getInstallBase(), 'product', '27.1')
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

async function getDocbasePortProcesses(docbaseName) {
  const { serverInfo } = await readInstalledConfiguration()
  return findProcessesOnPort(serverInfo[docbaseName]?.port)
}

function canConnectToPort(port) {
  const numericPort = Number(port)
  if (!Number.isInteger(numericPort) || numericPort <= 0 || numericPort > 65535) {
    return Promise.resolve(false)
  }

  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port: numericPort })
    const finish = (connected) => {
      socket.destroy()
      resolve(connected)
    }
    socket.setTimeout(2000)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

async function runDocbaseServerScript(docbaseRoot, scriptName) {
  const scriptPath = path.join(docbaseRoot, 'tomcat', 'bin', scriptName)
  await fs.access(scriptPath)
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
  const port = serverInfo[docbaseName]?.port
  const docbaseRoot = path.join(path.dirname(configPath), docbaseName)
  await runDocbaseServerScript(docbaseRoot, process.platform === 'win32' ? 'stopServer.bat' : 'stopServer.sh')
  const listeners = await findProcessesOnPort(port)
  for (const pid of new Set(listeners.map((listener) => listener.pid))) {
    if (process.platform === 'win32') {
      try {
        await execFileAsync('taskkill.exe', ['/PID', String(pid), '/T', '/F'])
      } catch (error) {
        const remaining = await findProcessesOnPort(port)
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
  let remaining = await findProcessesOnPort(port)
  if (process.platform !== 'win32' && remaining.length > 0) {
    for (const pid of new Set(remaining.map((listener) => listener.pid))) {
      try {
        process.kill(pid, 'SIGKILL')
      } catch (error) {
        if (error.code !== 'ESRCH') throw error
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
    remaining = await findProcessesOnPort(port)
  }

  if (remaining.length > 0) {
    const details = remaining.map(({ port: listenerPort, pid }) => `port ${listenerPort} (PID ${pid})`).join(', ')
    throw new Error(`Could not stop all applications using the configured port: ${details}.`)
  }
}

async function installAdminServer(zipPath, docbaseName, onProgress) {
  if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(docbaseName)) throw new Error('The selected docbase name is invalid.')
  const tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'querygrid-admin-install-'))
  try {
    onProgress(15, 'Preparing installation...', `Preparing Admin Server for ${docbaseName}.`)
    await extract(zipPath, { dir: tempDirectory })
    const { adminServerJarPath } = await inspectExtractedPackage(tempDirectory, zipPath)
    const { configPath } = await readInstalledConfiguration()
    const docbaseRoot = path.join(path.dirname(configPath), docbaseName)
    const serverappsDirectory = path.join(docbaseRoot, 'tomcat', 'serverapps')
    const jarDestination = path.join(serverappsDirectory, 'adminserver.jar')

    onProgress(45, 'Copying Admin Server...', `Copying adminserver.jar to ${serverappsDirectory}.`)
    await fs.mkdir(serverappsDirectory, { recursive: true })
    await fs.copyFile(adminServerJarPath, jarDestination)
    await fs.rm(path.join(docbaseRoot, 'admin_server'), { recursive: true, force: true })
    onProgress(80, 'Updating server configuration...', 'Updating qgServerInfo.json.')
    await updateAdminServerStatus(docbaseName, 'installed')
    onProgress(100, 'Admin Server installation completed successfully.', `Admin Server is installed for ${docbaseName}.`)
    return { success: true, jarDestination }
  } finally {
    await fs.rm(tempDirectory, { recursive: true, force: true })
  }
}

async function uninstallAdminServer(docbaseName, onProgress) {
  if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(docbaseName)) throw new Error('The selected docbase name is invalid.')
  const { configPath } = await readInstalledConfiguration()
  const docbaseRoot = path.join(path.dirname(configPath), docbaseName)
  const tomcatRoot = path.join(docbaseRoot, 'tomcat')
  const databaseInfoPath = path.join(tomcatRoot, 'conf', 'serverDatabaseInfo.json')
  const destination = path.join(docbaseRoot, 'tomcat', 'serverapps', 'adminserver.jar')
  const databaseInfo = JSON.parse(await fs.readFile(databaseInfoPath, 'utf8'))
  const originalDdlAuto = databaseInfo.hibernateDdlAuto
  let ddlAutoChanged = false
  let serviceMayBeRunning = false

  onProgress(10, 'Stopping QueryGrid services...', `Stopping services for ${docbaseName}.`)
  await stopDocbasePortProcesses(docbaseName)

  try {
    onProgress(20, 'Preparing database cleanup...', 'Setting hibernateDdlAuto to drop.')
    databaseInfo.hibernateDdlAuto = 'drop'
    await fs.writeFile(databaseInfoPath, JSON.stringify(databaseInfo, null, 2), 'utf8')
    ddlAutoChanged = true

    onProgress(30, 'Starting QueryGrid services...', `Starting services for ${docbaseName} to drop Admin Server objects.`)
    serviceMayBeRunning = true
    await runDocbaseServerScript(docbaseRoot, process.platform === 'win32' ? 'startServer.bat' : 'startServer.sh')

    onProgress(40, 'Dropping Admin Server objects...', 'Waiting 30 seconds for the database cleanup to complete.')
    await new Promise((resolve) => setTimeout(resolve, 30000))

    const portConnectable = await canConnectToPort(databaseInfo.port)
    onProgress(
      60,
      'Checking QueryGrid service...',
      portConnectable
        ? `The ${docbaseName} service is reachable; continuing cleanup.`
        : `The ${docbaseName} service is not reachable; continuing Admin Server file cleanup.`,
    )

    onProgress(70, 'Stopping QueryGrid services...', `Stopping services for ${docbaseName} after database cleanup.`)
    await stopDocbasePortProcesses(docbaseName)
    serviceMayBeRunning = false
  } finally {
    try {
      if (serviceMayBeRunning) await stopDocbasePortProcesses(docbaseName)
    } finally {
      if (ddlAutoChanged) {
        const currentDatabaseInfo = JSON.parse(await fs.readFile(databaseInfoPath, 'utf8'))
        if (originalDdlAuto === undefined) delete currentDatabaseInfo.hibernateDdlAuto
        else currentDatabaseInfo.hibernateDdlAuto = originalDdlAuto
        await fs.writeFile(databaseInfoPath, JSON.stringify(currentDatabaseInfo, null, 2), 'utf8')
      }
    }
  }

  onProgress(85, 'Removing Admin Server files...', `Removing Admin Server files for ${docbaseName}.`)
  await fs.rm(destination, { force: true })
  await fs.rm(path.join(docbaseRoot, 'admin_server'), { recursive: true, force: true })
  onProgress(95, 'Updating server configuration...', 'Updating qgServerInfo.json.')
  await updateAdminServerStatus(docbaseName, 'not installed')
  onProgress(100, 'Admin Server removal completed successfully.', `Admin Server was removed from ${docbaseName}.`)
  return { success: true }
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
}