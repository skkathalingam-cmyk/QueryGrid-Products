const { contextBridge, ipcRenderer } = require('electron')

async function invoke(channel, payload) {
	const result = await ipcRenderer.invoke(channel, payload)
	if (!result.ok) {
		const error = new Error(result.error)
		error.code = result.code
		throw error
	}
	return result.data
}

contextBridge.exposeInMainWorld('electronAPI', {
	getDocbases: () => invoke('server:docbases'),
	login: credentials => invoke('server:login', credentials),
	getDirectory: () => invoke('server:directory'),
	checkSession: () => invoke('server:session'),
	crud: request => invoke('server:crud', request),
	importLicenseKey: objectId => invoke('license:import-key', objectId),
	getLicenseCertificate: request => invoke('license:get-certificate', request),
	saveLicenseCertificate: request => invoke('license:save-certificate', request),
	syncLicense: objectId => invoke('license:sync', objectId ?? null),
	executeCommand: command => invoke('server:console', command),
	logout: () => invoke('server:logout'),
	confirmClose: shouldClose => invoke('app:close-response', shouldClose),
	onCloseRequested: callback => {
		const listener = () => callback()
		ipcRenderer.on('app:close-requested', listener)
		return () => ipcRenderer.removeListener('app:close-requested', listener)
	},
})