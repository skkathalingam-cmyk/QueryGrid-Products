const { app, BrowserWindow, dialog, ipcMain } = require('electron')
const path = require('path')
const {
  fetchSystemConfiguration,
  getDatabaseConfiguration,
  inspectPackage,
  installAdminServer,
  testDatabaseConnection,
  uninstallAdminServer,
  getDocbasePortProcesses,
  stopDocbasePortProcesses,
} = require('./configuratorService')

let mainWindow
let allowWindowClose = false

function sendProgress(progress, status, log) {
  mainWindow?.webContents.send('configuration-progress', { progress, status, log })
}

// Terminal progress event so the renderer shows a finished-with-error state instead of a bar stuck below 100%.
function sendFailureProgress(status, log) {
  mainWindow?.webContents.send('configuration-progress', { progress: 100, status, log, failed: true })
}

function registerIpcHandlers() {
  ipcMain.handle('get-database-configuration', async () => getDatabaseConfiguration())
  ipcMain.handle('test-database-connection', async (_event, credentials) => testDatabaseConnection(credentials))
  ipcMain.handle('fetch-system-configuration', async (_event, credentials) => fetchSystemConfiguration(credentials))
  ipcMain.handle('select-admin-package', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      filters: [{ name: 'Admin Server package', extensions: ['zip'] }],
    })
    if (result.canceled) return null
    return inspectPackage(result.filePaths[0])
  })
  ipcMain.handle('install-admin-server', async (_event, details) => {
    try {
      return await installAdminServer(details.zipPath, details.docbaseName, sendProgress)
    } catch (error) {
      sendFailureProgress('Admin Server installation failed.', error.message)
      return { success: false, message: error.message }
    }
  })
  ipcMain.handle('uninstall-admin-server', async (_event, docbaseName) => {
    try {
      const runningProcesses = await getDocbasePortProcesses(docbaseName)
      if (runningProcesses.length > 0) {
        const details = runningProcesses
          .map(({ processName, port, pid }) => `${processName} on port ${port} (PID ${pid})`)
          .join('\n')
        const { response } = await dialog.showMessageBox(mainWindow, {
          type: 'warning',
          title: 'Application Using Configured Port',
          message: `An application is running on a configured port (server or Licensing Service) for ${docbaseName}.`,
          detail: `${details}\n\nStop this application and continue uninstalling the Admin Server?`,
          buttons: ['Stop Application and Continue', 'Cancel Uninstall'],
          defaultId: 1,
          cancelId: 1,
        })
        if (response !== 0) return { success: false, cancelled: true }
        await stopDocbasePortProcesses(docbaseName)
      }
      return await uninstallAdminServer(docbaseName, sendProgress)
    } catch (error) {
      sendFailureProgress('Admin Server removal failed.', error.message)
      return { success: false, message: error.message }
    }
  })
  ipcMain.handle('close-app', (_event, confirmed = false) => {
    if (confirmed) allowWindowClose = true
    mainWindow?.close()
  })
}

function createWindow() {
  mainWindow = new BrowserWindow({
    title: 'QueryGrid Admin Server Configurator 27.1',
    icon: path.join(__dirname, '../buildResources/querygridInstaller.ico'),
    width: 1000,
    height: 700,
    minWidth: 1000,
    minHeight: 700,
    resizable: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !app.isPackaged,
    },
  })
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== mainWindow.webContents.getURL()) event.preventDefault()
  })

  if (process.env.NODE_ENV === 'development') mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL || 'http://127.0.0.1:5174')
  else mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))

  mainWindow.on('close', (event) => {
    if (allowWindowClose) return
    event.preventDefault()
    mainWindow.webContents.send('request-close-confirmation')
  })
}

app.whenReady().then(() => {
  registerIpcHandlers()
  createWindow()
})
app.on('before-quit', () => { allowWindowClose = true })
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
