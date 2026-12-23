const { app, BrowserWindow, dialog, ipcMain } = require('electron')
const fs = require('node:fs')
const path = require('path')
const { getDocbases, createServerClient } = require('./server-api.cjs')
const { isAllowedAuthorizationUrl } = require('./url-policy.cjs')
const { completeAuthorizationUrl, isIncompleteAuthorizationUrl, licenseUpdatesFromDocument } = require('./license-utils.cjs')

let mainWindow
let closePromptOpen = false
let allowClose = false
let pendingClosePrompt = false
const serverClient = createServerClient()

async function importLicenseKey(objectId) {
  validateLicenseObjectId(objectId)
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
  const { updates, authorizationUrl } = licenseUpdatesFromDocument(licenseFile)
  const result = await serverClient.crud({ resource: 'licenses', method: 'PUT', objectId,
    data: { ...updates, licenseAuthURL: authorizationUrl } })
  return { ...result, authorizationIncomplete: isIncompleteAuthorizationUrl(authorizationUrl) }
}

function validateLicenseObjectId(objectId) {
  if (typeof objectId !== 'string' || !/^[A-Za-z0-9_-]{1,30}$/.test(objectId)) {
    throw new Error('Invalid license record ID.')
  }
}

function completedAuthorizationUrl(authorizationUrl, clientSecret) {
  if (typeof authorizationUrl !== 'string' || !authorizationUrl.trim() || authorizationUrl.length > 4096) {
    throw new Error('Enter a valid authorization URL.')
  }
  const completed = completeAuthorizationUrl(authorizationUrl.trim(), clientSecret)
  let url
  try { url = new URL(completed) }
  catch { throw new Error('Enter a valid authorization URL.') }
  if (!isAllowedAuthorizationUrl(url)) {
    throw new Error('Authorization URLs must use HTTPS, or HTTP on localhost.')
  }
  return { completed, url }
}

// Accepts the legacy string argument or { authorizationUrl, clientSecret }; the secret replaces the
// <client_secret> placeholder and is never logged or returned separately.
async function getLicenseCertificate(request) {
  const { authorizationUrl, clientSecret } = typeof request === 'string' ? { authorizationUrl: request } : request || {}
  const { completed, url } = completedAuthorizationUrl(authorizationUrl, clientSecret)

  let response
  try {
    response = await fetch(url, { headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(12000), redirect: 'error' })
  } catch {
    throw new Error('Unable to reach the certificate service or the request timed out.')
  }
  if (response.status === 401) throw new Error('The Licensing Service rejected the client credentials (HTTP 401). Check the client secret.')
  if (response.status === 403) throw new Error('The license partition is expired or not yet active (HTTP 403).')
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
  return { certificateJson: JSON.stringify(certificate, null, 2), authorizationUrl: completed }
}

async function saveLicenseCertificate(request) {
  const { objectId, certificateJson, authorizationUrl } = request || {}
  validateLicenseObjectId(objectId)
  if (typeof certificateJson !== 'string' || certificateJson.length > 65536) {
    throw new Error('Get the certificate before saving it.')
  }
  if (isIncompleteAuthorizationUrl(authorizationUrl)) {
    throw new Error('Enter the client secret and get the certificate again before saving it.')
  }
  const { completed } = completedAuthorizationUrl(authorizationUrl)
  let certificate
  try { certificate = JSON.parse(certificateJson) }
  catch { throw new Error('The certificate JSON is invalid.') }
  const { updates } = licenseUpdatesFromDocument(certificate, { source: 'certificate',
    requireVersion: false, requireMaxCounters: false })
  return serverClient.crud({ resource: 'licenses', method: 'PUT', objectId,
    data: { ...updates, licenseAuthURL: completed } })
}

async function syncLicense(objectId) {
  if (objectId != null) validateLicenseObjectId(objectId)
  return serverClient.syncLicenses(objectId ?? null)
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
    'license:get-certificate': request => getLicenseCertificate(request),
    'license:save-certificate': request => saveLicenseCertificate(request),
    'license:sync': objectId => syncLicense(objectId),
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