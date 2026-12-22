const { app, BrowserWindow, dialog, ipcMain } = require('electron')
const fs = require('node:fs')
const path = require('path')
const { getDocbases, createServerClient } = require('./server-api.cjs')
const { isAllowedAuthorizationUrl } = require('./url-policy.cjs')

let mainWindow
let closePromptOpen = false
let allowClose = false
let pendingClosePrompt = false
const serverClient = createServerClient()

async function importLicenseKey(objectId) {
  if (typeof objectId !== 'string' || !/^[A-Za-z0-9_-]{1,30}$/.test(objectId)) {
    throw new Error('Invalid license record ID.')
  }
  const selection = await dialog.showOpenDialog(mainWindow, {
    title: 'Add License Key',
    properties: ['openFile'],
    filters: [{ name: 'QueryGrid license files', extensions: ['lic', 'dat'] }],
  })
  if (selection.canceled || !selection.filePaths[0]) return null

  const filePath = selection.filePaths[0]
  if (!/\.(lic|dat)$/i.test(path.extname(filePath))) {
    throw new Error('Choose a .lic or .dat license file.')
  }
  const fileInfo = await fs.promises.stat(filePath)
  if (!fileInfo.isFile() || fileInfo.size > 65536) {
    throw new Error('License files must be smaller than 64 KB.')
  }

  let licenseFile
  try { licenseFile = JSON.parse(await fs.promises.readFile(filePath, 'utf8')) }
  catch { throw new Error('The license file must contain valid QueryGrid license JSON.') }
  if (!licenseFile || licenseFile.format !== 'querygrid-license' || licenseFile.version !== 27.1) {
    throw new Error('The license file must use the QueryGrid license format version 27.1.')
  }
  if (typeof licenseFile.licenseId !== 'string' || !licenseFile.licenseId.trim()
      || licenseFile.licenseId.trim().length > 128) {
    throw new Error('The license file must contain a valid service licenseId.')
  }
  if (typeof licenseFile.licenseKey !== 'string' || !licenseFile.licenseKey.trim()
      || licenseFile.licenseKey.trim().length > 64) {
    throw new Error('The license file must contain a licenseKey of 1 to 64 characters.')
  }
  if (!Number.isInteger(licenseFile.maxCounters) || licenseFile.maxCounters < 0
      || licenseFile.maxCounters > 2147483647) {
    throw new Error('The license file must contain a non-negative 32-bit integer maxCounters value.')
  }
  let authorizationUrl
  if (licenseFile.authorizationUrl != null && typeof licenseFile.authorizationUrl !== 'string') {
    throw new Error('The license file authorizationUrl must be a string.')
  }
  if (licenseFile.authorizationUrl?.trim()) {
    authorizationUrl = licenseFile.authorizationUrl.trim()
    if (authorizationUrl.length > 4096) {
      throw new Error('The license file authorizationUrl must not exceed 4096 characters.')
    }
    let parsedAuthorizationUrl
    try { parsedAuthorizationUrl = new URL(authorizationUrl) }
    catch { throw new Error('The license file authorizationUrl must be a valid URL.') }
    if (!isAllowedAuthorizationUrl(parsedAuthorizationUrl)) {
      throw new Error('The license file authorizationUrl must use HTTPS, or HTTP on localhost.')
    }
  }
  const licenseUpdates = { licenseKey: licenseFile.licenseKey.trim(),
    externalLicenseId: licenseFile.licenseId.trim(), maxCounters: licenseFile.maxCounters,
    licenseAuthURL: authorizationUrl || null }
  return serverClient.crud({ resource: 'licenses', method: 'PUT', objectId,
    data: licenseUpdates })
}

async function getLicenseCertificate(authorizationUrl) {
  if (typeof authorizationUrl !== 'string' || !authorizationUrl.trim() || authorizationUrl.length > 4096) {
    throw new Error('Enter a valid authorization URL.')
  }
  let url
  try { url = new URL(authorizationUrl.trim()) }
  catch { throw new Error('Enter a valid authorization URL.') }
  if (!isAllowedAuthorizationUrl(url)) {
    throw new Error('Authorization URLs must use HTTPS, or HTTP on localhost.')
  }

  let response
  try {
    response = await fetch(url, { headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(12000), redirect: 'error' })
  } catch {
    throw new Error('Unable to reach the certificate service or the request timed out.')
  }
  if (!response.ok) throw new Error(`Certificate service returned HTTP ${response.status}.`)
  const contentLength = Number(response.headers.get('content-length'))
  if (Number.isFinite(contentLength) && contentLength > 65536) {
    throw new Error('The certificate response must be smaller than 64 KB.')
  }
  const responseText = await response.text()
  if (Buffer.byteLength(responseText, 'utf8') > 65536) {
    throw new Error('The certificate response must be smaller than 64 KB.')
  }
  let certificate
  try { certificate = JSON.parse(responseText) }
  catch { throw new Error('The certificate service must return valid JSON.') }
  return JSON.stringify(certificate, null, 2)
}

function createWindow() {
  const window = new BrowserWindow({ width: 1180, height: 800, minWidth: 520, minHeight: 640, backgroundColor: '#F5F7FB', autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } })
  mainWindow = window
  window.on('close', event => {
    if (allowClose || closePromptOpen) return
    event.preventDefault()
    closePromptOpen = true
    if (window.webContents.isLoading()) pendingClosePrompt = true
    else window.webContents.send('app:close-requested')
  })
  window.webContents.on('did-finish-load', () => {
    if (!pendingClosePrompt) return
    pendingClosePrompt = false
    window.webContents.send('app:close-requested')
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event, url) => {
    if (url !== window.webContents.getURL()) event.preventDefault()
  })
  const devServerUrl = process.env.VITE_DEV_SERVER_URL
    || (process.env.NODE_ENV === 'development' ? 'http://127.0.0.1:5175' : null)
  if (devServerUrl) {
    window.loadURL(devServerUrl)
    return
  }

  const appHtml = path.join(__dirname, '../dist/index.html')
  if (app.isPackaged || fs.existsSync(appHtml)) {
    window.loadFile(appHtml)
    return
  }

  app.quit()
}

app.whenReady().then(() => {
  for (const [channel, handler] of Object.entries({ 'server:docbases': getDocbases,
    'server:login': credentials => serverClient.login(credentials),
    'server:directory': () => serverClient.getDirectory(),
    'server:session': () => serverClient.checkSession(),
    'server:crud': payload => serverClient.crud(payload),
    'server:console': command => serverClient.executeCommand(command),
    'license:import-key': objectId => importLicenseKey(objectId),
    'license:get-certificate': authorizationUrl => getLicenseCertificate(authorizationUrl),
    'server:logout': () => serverClient.logout() })) {
    ipcMain.handle(channel, async (event, payload) => {
      if (event.sender !== mainWindow?.webContents) return { ok: false, error: 'Unauthorized window.' }
      try { return { ok: true, data: await handler(payload) } }
        catch (error) { return { ok: false, error: error.message, code: error.code } }
    })
  }
  ipcMain.handle('app:close-response', (event, shouldClose) => {
    if (event.sender !== mainWindow?.webContents || !closePromptOpen) return { ok: false, error: 'No close confirmation is pending.' }
    closePromptOpen = false
    if (shouldClose === true) {
      allowClose = true
      app.quit()
    }
    return { ok: true }
  })
  createWindow()
})
app.on('before-quit', () => { void serverClient.logout().catch(() => {}) })
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })