const { app, BrowserWindow, ipcMain, Menu, clipboard } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { readFileSync } = require('node:fs');
const axios = require('axios');

const isDev = !app.isPackaged;
const DEFAULT_INSTALL_BASE = 'C:\\QueryGrid';

// Same lookup as the Installer and Configurator: explicit override, then the install-location
// pointer written by the Installer, then the default install base.
function resolveServerInfoPath() {
  if (process.env.QGLS_SERVER_INFO_PATH) return process.env.QGLS_SERVER_INFO_PATH;
  let installBase = DEFAULT_INSTALL_BASE;
  try {
    const pointerPath = path.join(process.env.ProgramData || 'C:\\ProgramData', 'QueryGrid', 'installLocation.txt');
    installBase = readFileSync(pointerPath, 'utf8').trim() || DEFAULT_INSTALL_BASE;
  } catch {
    installBase = DEFAULT_INSTALL_BASE;
  }
  return path.join(installBase, 'product', '27.1', 'server', 'config', 'qgServerInfo.json');
}

const defaultApiBase = (process.env.QGLS_API_BASE || 'http://127.0.0.1:8443/qg-ls').replace(/\/+$/, '');
let mainWindow;
let docbases = [];
let selectedApiBase = defaultApiBase;
let closeRequestPending = false;
let allowWindowClose = false;

async function readDocbases() {
  const serverInfoPath = resolveServerInfoPath();
  try {
    const content = await fs.readFile(serverInfoPath, 'utf8');
    const configuration = JSON.parse(content);
    if (!configuration || typeof configuration !== 'object' || Array.isArray(configuration)) {
      throw new Error('The root value must be a JSON object.');
    }
    return Object.entries(configuration)
      .filter(([, settings]) => settings
        && typeof settings === 'object'
        && !Array.isArray(settings)
        && String(settings.qgLS || '').toLowerCase() === 'configured'
        && Number.isInteger(Number(settings.LSPort))
        && Number(settings.LSPort) > 0
        && Number(settings.LSPort) <= 65535)
      .map(([name, settings]) => ({
        name,
        apiBase: `http://127.0.0.1:${Number(settings.LSPort)}/qg-ls`
      }));
  } catch (error) {
    if (error.code === 'ENOENT') {
      console.warn(`QGLS docbase configuration not found at ${serverInfoPath}; sign-in requires qgLS configured entries.`);
      return { error: `Docbase configuration file was not found: ${serverInfoPath}` };
    }
    console.error(`Unable to read QGLS docbase configuration at ${serverInfoPath}: ${error.message}`);
    return { error: `Unable to read or parse docbase configuration: ${error.message}` };
  }
}

function createWindow() {
  allowWindowClose = false;
  closeRequestPending = false;
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 390,
    minHeight: 640,
    title: 'QueryGrid License Services 27.1',
    resizable: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  Menu.setApplicationMenu(null);
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== mainWindow.webContents.getURL()) event.preventDefault();
  });
  if (isDev) {
    const previewQuery = process.env.QGLS_PREVIEW === '1' ? '?preview=1' : '';
    mainWindow.loadURL(`http://127.0.0.1:8440/${previewQuery}`);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  mainWindow.on('close', (event) => {
    if (allowWindowClose) return;
    event.preventDefault();
    if (closeRequestPending) return;
    closeRequestPending = true;
    mainWindow.webContents.send('qgls:close-requested');
  });
}

ipcMain.handle('qgls:request', async (_event, request) => {
  if (!request || typeof request.path !== 'string' || !request.path.startsWith('/')) {
    throw new Error('Invalid API request path');
  }
  const configuredBase = new URL(selectedApiBase);
  const basePath = configuredBase.pathname.replace(/\/+$/, '');
  const url = request.path === basePath || request.path.startsWith(`${basePath}/`)
    ? new URL(request.path, configuredBase.origin)
    : new URL(`${selectedApiBase}${request.path}`);
  if (url.origin !== configuredBase.origin
      || (url.pathname !== basePath && !url.pathname.startsWith(`${basePath}/`))) {
    throw new Error('API request is outside the configured QGLS service');
  }
  const response = await axios.request({
    url: url.toString(),
    method: request.method || 'GET',
    headers: request.headers || {},
    data: request.body,
    responseType: 'arraybuffer',
    validateStatus: () => true
  });
  const contentType = response.headers['content-type'] || '';
  const headers = response.headers;
  if (contentType.includes('application/octet-stream')) {
    return {
      status: response.status,
      ok: response.status >= 200 && response.status < 300,
      headers,
      base64: Buffer.from(response.data).toString('base64')
    };
  }
  return {
    status: response.status,
    ok: response.status >= 200 && response.status < 300,
    headers,
    text: Buffer.from(response.data).toString('utf8')
  };
});

ipcMain.handle('qgls:clipboard-write', async (_event, text) => {
  if (typeof text !== 'string') {
    throw new TypeError('Clipboard value must be text');
  }
  clipboard.writeText(text);
  return true;
});

ipcMain.handle('qgls:config', async () => {
  const result = await readDocbases();
  if (Array.isArray(result)) {
    docbases = result;
    return { docbases, selectedDocbase: docbases[0]?.name || '', configError: '' };
  }
  docbases = [];
  return { docbases, selectedDocbase: '', configError: result.error };
});

ipcMain.handle('qgls:select-docbase', (_event, name) => {
  const selected = docbases.find((docbase) => docbase.name === name);
  if (!selected) throw new Error('Select a QGLS-configured docbase before signing in.');
  selectedApiBase = selected.apiBase;
  return { apiBase: selectedApiBase };
});

ipcMain.handle('qgls:confirm-close', () => {
  if (!mainWindow || !closeRequestPending) return false;
  closeRequestPending = false;
  allowWindowClose = true;
  mainWindow.close();
  return true;
});

ipcMain.handle('qgls:cancel-close', () => {
  closeRequestPending = false;
  return true;
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
