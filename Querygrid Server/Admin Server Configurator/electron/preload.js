const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
	closeApp: (confirmed = false) => ipcRenderer.invoke('close-app', confirmed),
	onRequestCloseConfirmation: (callback) => {
		const listener = () => callback()
		ipcRenderer.on('request-close-confirmation', listener)
		return () => ipcRenderer.removeListener('request-close-confirmation', listener)
	},
	getDatabaseConfiguration: () => ipcRenderer.invoke('get-database-configuration'),
	testDatabaseConnection: (credentials) => ipcRenderer.invoke('test-database-connection', credentials),
	fetchSystemConfiguration: (credentials) => ipcRenderer.invoke('fetch-system-configuration', credentials),
	selectAdminPackage: () => ipcRenderer.invoke('select-admin-package'),
	installAdminServer: (details) => ipcRenderer.invoke('install-admin-server', details),
	uninstallAdminServer: (docbaseName) => ipcRenderer.invoke('uninstall-admin-server', docbaseName),
	onConfigurationProgress: (callback) => {
		const listener = (_event, update) => callback(update)
		ipcRenderer.on('configuration-progress', listener)
		return () => ipcRenderer.removeListener('configuration-progress', listener)
	},
})
