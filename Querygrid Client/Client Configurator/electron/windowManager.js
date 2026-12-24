const path = require('path');
const { pathToFileURL } = require('url');
const { BrowserWindow, Menu, app } = require('electron');
const { isWindowCloseAllowed } = require('./appState');

const DEV_SERVER_URL = 'http://127.0.0.1:5182';
const PACKAGED_INDEX = path.join(__dirname, '../dist/index.html');

let mainWindow;

function getRendererUrl() {
  return app.isPackaged ? pathToFileURL(PACKAGED_INDEX).href : `${DEV_SERVER_URL}/`;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    title: 'QueryGrid Client Configurator 27.1',
    icon: path.join(__dirname, '../buildResources/querygridInstaller.ico'),
    width: 1000,
    height: 700,
    minWidth: 1000,
    minHeight: 700,
    resizable: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  Menu.setApplicationMenu(null);
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== mainWindow.webContents.getURL()) event.preventDefault();
  });

  if (app.isPackaged) {
    mainWindow.loadFile(PACKAGED_INDEX);
  } else {
    mainWindow.loadURL(DEV_SERVER_URL);
  }

  mainWindow.on('close', (event) => {
    if (!isWindowCloseAllowed()) {
      event.preventDefault();
      mainWindow.webContents.send('request-close-confirmation');
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  return mainWindow;
}

function getMainWindow() {
  return mainWindow;
}

module.exports = {
  createWindow,
  getMainWindow,
  getRendererUrl,
};
