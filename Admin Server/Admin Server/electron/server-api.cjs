const { readFile } = require('node:fs/promises')
const { readFileSync } = require('node:fs')
const path = require('node:path')

const DEFAULT_INSTALL_BASE = 'C:\\QueryGrid'
const SERVER_VERSION = '27.1'

// Same lookup as the Installer and Configurator: explicit override, then the install-location
// pointer written by the Installer, then the default install base.
function resolveServerInfoPath() {
  if (process.env.QUERYGRID_SERVER_INFO) return process.env.QUERYGRID_SERVER_INFO
  let installBase
  try {
    const pointerPath = path.join(process.env.ProgramData || 'C:\\ProgramData', 'QueryGrid', 'installLocation.txt')
    installBase = readFileSync(pointerPath, 'utf8').trim() || DEFAULT_INSTALL_BASE
  } catch {
    installBase = DEFAULT_INSTALL_BASE
  }
  return path.join(installBase, 'product', SERVER_VERSION, 'server', 'config', 'qgServerInfo.json')
}

async function getDocbases() {
  const configFile = resolveServerInfoPath()
  let configuration
  try {
    configuration = JSON.parse(await readFile(configFile, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error(`Server configuration was not found at ${configFile}.`, { cause: error })
    throw new Error('Unable to read server configuration. Check that qgServerInfo.json contains valid JSON.', { cause: error })
  }
  if (!configuration || typeof configuration !== 'object' || Array.isArray(configuration)) {
    throw new Error('Server configuration must contain docbase names and their port settings.')
  }
  const docbases = Object.entries(configuration).flatMap(([name, details]) => {
    const port = Number(details?.port)
    if (!name.trim() || !Number.isInteger(port) || port < 1 || port > 65535) return []
    // Licensing Service docbases are dedicated to QGLS and never host an Admin Server.
    if (String(details?.qgLS || '').toLowerCase() === 'configured') return []
    return [{ name, port, baseUrl: `http://127.0.0.1:${port}`, installation: String(details.admin_server || 'not installed') }]
  }).sort((first, second) => first.name.localeCompare(second.name))
  if (!docbases.length) throw new Error('No docbases with valid server ports were found in qgServerInfo.json.')
  return docbases
}

// Validation failures carry { error } or { message }; Spring's default error page body is not user-facing.
async function responseErrorMessage(response) {
  try {
    const body = JSON.parse(await response.text())
    if (typeof body?.message === 'string' && body.message.trim()) return body.message.trim()
    if (typeof body?.error === 'string' && body.error.trim() && body.timestamp === undefined) return body.error.trim()
  } catch {
    return ''
  }
  return ''
}

function createServerClient() {
  let activeSession = null

  async function request(state, route, options = {}) {
    const { allowNotFound = false, ...fetchOptions } = options
    let response
    try {
      response = await fetch(`${state.baseUrl}${route}`, {
        ...fetchOptions,
        headers: { ...fetchOptions.headers, ...(state.cookie ? { Cookie: state.cookie } : {}) },
        signal: AbortSignal.timeout(12000),
        redirect: 'error',
      })
    } catch {
      throw new Error('Cannot reach the admin server. Check that it is running on the selected docbase port.')
    }
    for (const cookie of response.headers.getSetCookie()) {
      if (cookie.startsWith('JSESSIONID=')) state.cookie = cookie.split(';', 1)[0]
    }
    if (response.status === 404 && allowNotFound) return response
    if (!response.ok) {
      if (response.status === 409) {
        const errorText = await response.text()
        let errorMessage = errorText
        if (errorText) {
          try {
            const errorBody = JSON.parse(errorText)
            errorMessage = errorBody.error || errorBody.message || errorText
          } catch {
            errorMessage = errorText
          }
        }
        throw new Error(errorMessage || 'Maximum License Allocation Reached')
      }
      if (response.status === 401) {
        if (state === activeSession && route !== '/login') {
          activeSession = null
          const error = new Error('Your session expired after 30 minutes of inactivity. Sign in again to continue.')
          error.code = 'SESSION_EXPIRED'
          throw error
        }
        throw new Error('Sign-in was denied. Check your credentials and administrator or executor-group access.')
      }
      if (response.status === 403) throw new Error('The server rejected the session security token. Please try signing in again.')
      throw new Error(await responseErrorMessage(response)
        || `The admin server could not complete this request (HTTP ${response.status}).`)
    }
    return response
  }

  async function getCsrf(state) {
    const token = await (await request(state, '/csrf')).json()
    if (typeof token.headerName !== 'string' || typeof token.token !== 'string') {
      throw new Error('The selected server returned an invalid security token.')
    }
    return token
  }

  async function logout() {
    const previous = activeSession
    if (!previous) return
    try {
      const token = await getCsrf(previous)
      await request(previous, '/logout', { method: 'POST', headers: { [token.headerName]: token.token } })
    } finally {
      if (activeSession === previous) activeSession = null
    }
  }

  async function checkSession() {
    if (!activeSession) {
      const error = new Error('Your session expired after 30 minutes of inactivity. Sign in again to continue.')
      error.code = 'SESSION_EXPIRED'
      throw error
    }
    return (await request(activeSession, '/session')).json()
  }

  async function getDirectory() {
    if (!activeSession) throw new Error('Your session has ended. Sign in again to view this docbase.')
    const response = await request(activeSession, '/directory', { allowNotFound: true })
    if (response.status === 404) return { users: [], groups: [], licenses: [], types: { userRoles: [], groupRoles: [], licenseTypes: [] } }
    let directory
    try { directory = await response.json() }
    catch { throw new Error('The admin server returned an invalid directory response.') }
    return {
      users: Array.isArray(directory?.users) ? directory.users : [],
      groups: Array.isArray(directory?.groups) ? directory.groups : [],
      licenses: Array.isArray(directory?.licenses) ? directory.licenses : [],
      types: {
        userRoles: Array.isArray(directory?.types?.userRoles) ? directory.types.userRoles : [],
        groupRoles: Array.isArray(directory?.types?.groupRoles) ? directory.types.groupRoles : [],
        licenseTypes: Array.isArray(directory?.types?.licenseTypes) ? directory.types.licenseTypes : [],
      },
    }
  }

  async function crud({ resource, method, objectId, data }) {
    const resourcePaths = { users: 'users', groups: 'groups', licenses: 'licenses' }
    const path = resourcePaths[resource]
    const verb = String(method || '').toUpperCase()
    if (!path || !['GET', 'POST', 'PUT', 'DELETE'].includes(verb)) {
      throw new Error('Unsupported CRUD resource or HTTP method.')
    }
    if (objectId != null && (typeof objectId !== 'string' || !objectId)) {
      throw new Error('Invalid record ID.')
    }
    if (verb === 'POST' && objectId) throw new Error('New records are created without a record ID.')
    if ((verb === 'PUT' || verb === 'DELETE') && !objectId) throw new Error('A record ID is required to update or delete.')
    if (!activeSession) {
      const error = new Error('Your session expired after 30 minutes of inactivity. Sign in again to continue.')
      error.code = 'SESSION_EXPIRED'
      throw error
    }
    const route = `/api/${path}${objectId ? `/${encodeURIComponent(objectId)}` : ''}`
    const options = { method: verb }
    if (verb !== 'GET') {
      const token = await getCsrf(activeSession)
      options.headers = { [token.headerName]: token.token }
    }
    if (verb === 'POST' || verb === 'PUT') {
      options.headers['Content-Type'] = 'application/json'
      options.body = JSON.stringify(data || {})
    }
    const response = await request(activeSession, route, options)
    return {
      status: response.status,
      statusText: response.statusText,
      data: response.status === 204 ? null : await response.json(),
    }
  }

  // objectId null/undefined synchronizes every license that has an authorization URL (contract C5).
  async function syncLicenses(objectId) {
    if (objectId != null && (typeof objectId !== 'string' || !/^[A-Za-z0-9_-]{1,30}$/.test(objectId))) {
      throw new Error('Invalid license record ID.')
    }
    if (!activeSession) {
      const error = new Error('Your session expired after 30 minutes of inactivity. Sign in again to continue.')
      error.code = 'SESSION_EXPIRED'
      throw error
    }
    const token = await getCsrf(activeSession)
    const route = objectId == null ? '/api/licenses/sync' : `/api/licenses/${encodeURIComponent(objectId)}/sync`
    const response = await request(activeSession, route, { method: 'POST', headers: { [token.headerName]: token.token } })
    try { return await response.json() }
    catch { throw new Error('The admin server returned an invalid license sync response.') }
  }

  async function executeCommand(command) {
    if (!activeSession) {
      const error = new Error('Your session expired after 30 minutes of inactivity. Sign in again to continue.')
      error.code = 'SESSION_EXPIRED'
      throw error
    }
    if (typeof command !== 'string' || !command.trim() || command.length > 16384) {
      throw new Error('Enter a command of 1 to 16384 characters.')
    }
    const token = await getCsrf(activeSession)
    const response = await request(activeSession, '/console', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', [token.headerName]: token.token },
      body: command,
    })
    return response.text()
  }

  async function login(credentials) {
    if (!credentials || typeof credentials.docbase !== 'string' || typeof credentials.username !== 'string'
        || typeof credentials.password !== 'string' || !credentials.username.trim() || !credentials.password
        || credentials.username.length > 255 || credentials.password.length > 1024) {
      throw new Error('Enter a docbase, username, and password to sign in.')
    }
    const selected = (await getDocbases()).find(docbase => docbase.name === credentials.docbase)
    if (!selected) throw new Error('The selected docbase is no longer configured. Refresh the docbase list.')
    await logout()
    const state = { baseUrl: selected.baseUrl, cookie: '' }
    const token = await getCsrf(state)
    const response = await request(state, '/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [token.headerName]: token.token },
      body: JSON.stringify({ repository: selected.name, username: credentials.username.trim(), password: credentials.password }),
    })
    const info = await response.json()
    if (info.authenticated !== true || info.repository !== selected.name) {
      throw new Error('The server did not establish a session for the selected docbase.')
    }
    activeSession = state
    return { authenticated: true, repository: info.repository, username: info.username,
      sessionInstance: info.sessionInstance, baseUrl: state.baseUrl }
  }

  return { login, logout, getDirectory, checkSession, crud, syncLicenses, executeCommand }
}

module.exports = { getDocbases, createServerClient, resolveServerInfoPath }