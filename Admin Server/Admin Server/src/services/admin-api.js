import axios from 'axios'

function parseRequestData(data) {
  if (typeof data !== 'string') return data
  try { return JSON.parse(data) }
  catch { return data }
}

async function electronAxiosAdapter(config) {
  const route = new URL(axios.getUri(config), 'http://querygrid.local').pathname
  const match = route.match(/^\/api\/(users|groups|licenses)(?:\/([^/]+))?$/)
  if (!match) throw new Error(`Unsupported Admin Console API path: ${route}`)
  const response = await window.electronAPI.crud({
    resource: match[1],
    objectId: match[2] ? decodeURIComponent(match[2]) : undefined,
    method: config.method.toUpperCase(),
    data: parseRequestData(config.data),
  })
  return {
    data: response.data,
    status: response.status,
    statusText: response.statusText,
    headers: {},
    config,
    request: null,
  }
}

export const adminAxios = axios.create({
  baseURL: '/api',
  withCredentials: true,
  ...(window.electronAPI?.crud ? { adapter: electronAxiosAdapter } : {}),
})

function resourceApi(resource) {
  return {
    list: () => adminAxios.get(`/${resource}`),
    get: objectId => adminAxios.get(`/${resource}/${encodeURIComponent(objectId)}`),
    create: values => adminAxios.post(`/${resource}`, values),
    update: (objectId, values) => adminAxios.put(`/${resource}/${encodeURIComponent(objectId)}`, values),
    delete: objectId => adminAxios.delete(`/${resource}/${encodeURIComponent(objectId)}`),
  }
}

export const usersApi = resourceApi('users')
export const groupsApi = resourceApi('groups')
export const licensesApi = resourceApi('licenses')