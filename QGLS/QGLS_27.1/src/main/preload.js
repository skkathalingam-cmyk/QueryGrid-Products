const { contextBridge, ipcRenderer } = require('electron');
const closeRequestListeners = new Set();
let closeRequestReceived = false;

ipcRenderer.on('qgls:close-requested', () => {
  closeRequestReceived = true;
  closeRequestListeners.forEach((listener) => listener());
});

contextBridge.exposeInMainWorld('electronAPI', {
  request: (request) => ipcRenderer.invoke('qgls:request', request),
  writeClipboard: (text) => ipcRenderer.invoke('qgls:clipboard-write', text),
  getConfig: () => ipcRenderer.invoke('qgls:config'),
  selectDocbase: (name) => ipcRenderer.invoke('qgls:select-docbase', name),
  onCloseRequested: (callback) => {
    closeRequestListeners.add(callback);
    if (closeRequestReceived) callback();
    return () => closeRequestListeners.delete(callback);
  },
  confirmClose: () => ipcRenderer.invoke('qgls:confirm-close'),
  cancelClose: () => ipcRenderer.invoke('qgls:cancel-close')
});
