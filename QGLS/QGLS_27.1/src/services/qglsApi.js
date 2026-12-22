import axios from 'axios';

export const LICENSE_VERSION = 27.1;

let apiBase = (import.meta.env.VITE_QGLS_API_BASE || 'http://localhost:8443/qg-ls').replace(/\/+$/, '');

export function configureApiBase(value) {
  const candidate = new URL(value);
  if (!['http:', 'https:'].includes(candidate.protocol)) throw new Error('QGLS API base must use HTTP or HTTPS');
  apiBase = candidate.toString().replace(/\/+$/, '');
}

export function getApiBase() {
  return apiBase;
}

async function request(path, { method = 'GET', auth, body, responseType = 'json' } = {}) {
  const headers = {};
  if (auth) headers.Authorization = `Basic ${auth}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const url = new URL(`${apiBase}${path}`);
  const requestPath = url.toString();
  let result;
  if (window.electronAPI?.request) {
    result = await window.electronAPI.request({
      path: `${url.pathname}${url.search}`,
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } else {
    const response = await axios.request({
      url: requestPath,
      method,
      headers,
      data: body === undefined ? undefined : body,
      responseType: responseType === 'blob' ? 'blob' : 'text',
      transformResponse: [(data) => data],
      validateStatus: () => true
    });
    result = {
      status: response.status,
      ok: response.status >= 200 && response.status < 300,
      text: responseType === 'blob' ? '' : response.data,
      blob: responseType === 'blob' ? response.data : undefined
    };
  }

  if (!result.ok) {
    let detail = `Request failed (${result.status})`;
    try {
      const problem = result.text ? JSON.parse(result.text) : null;
      detail = problem?.detail || problem?.message || detail;
      if (problem?.errors?.length) detail += `: ${problem.errors.join('; ')}`;
    } catch {
      if (result.text) detail = result.text;
    }
    const error = new Error(detail);
    error.status = result.status;
    throw error;
  }
  if (responseType === 'blob') {
    if (result.blob) return result.blob;
    const bytes = Uint8Array.from(atob(result.base64 || ''), (character) => character.charCodeAt(0));
    return new Blob([bytes], { type: 'application/octet-stream' });
  }
  if (method === 'DELETE' || result.status === 204 || !result.text) return null;
  return JSON.parse(result.text);
}

export const qglsApi = {
  configureApiBase,
  async signIn(username, password) {
    const auth = btoa(`${username}:${password}`);
    const partitions = await request('/api/partitions', { auth });
    return { auth, partitions };
  },
  listPartitions: (auth) => request('/api/partitions', { auth }),
  getPartition: (auth, id) => request(`/api/partitions/${encodeURIComponent(id)}`, { auth }),
  createPartition: (auth, data) => request('/api/partitions', { method: 'POST', auth, body: data }),
  updatePartition: (auth, id, data) =>
    request(`/api/partitions/${encodeURIComponent(id)}`, { method: 'PUT', auth, body: data }),
  deletePartition: (auth, id) =>
    request(`/api/partitions/${encodeURIComponent(id)}`, { method: 'DELETE', auth }),
  createClient: (auth, partitionId, data) =>
    request(`/api/partitions/${encodeURIComponent(partitionId)}/clients`, { method: 'POST', auth, body: data }),
  getClient: (auth, partitionId, clientId) =>
    request(`/api/partitions/${encodeURIComponent(partitionId)}/clients/${encodeURIComponent(clientId)}`, { auth }),
  deleteClient: (auth, partitionId, clientId) =>
    request(`/api/partitions/${encodeURIComponent(partitionId)}/clients/${encodeURIComponent(clientId)}`, {
      method: 'DELETE', auth
    }),
  regenerateSecret: (auth, partitionId, clientId) =>
    request(`/api/partitions/${encodeURIComponent(partitionId)}/clients/${encodeURIComponent(clientId)}/secret`, {
      method: 'POST', auth
    }),
  downloadLicense: (auth, partitionId, clientId) =>
    request(`/api/partitions/${encodeURIComponent(partitionId)}/clients/${encodeURIComponent(clientId)}/license`, {
      auth, responseType: 'blob'
    }),
  getCertificate: (partitionId, clientId, secret) => {
    const query = new URLSearchParams({ client_id: clientId, client_secret: secret });
    return `${apiBase}/licenses/${encodeURIComponent(partitionId)}/getcertificate?${query}`;
  },
  verifyEndpoint: (partitionId) => `${apiBase}/licenses/${encodeURIComponent(partitionId)}/verify`
};

export async function copyToClipboard(value) {
  if (window.electronAPI?.writeClipboard) return window.electronAPI.writeClipboard(value);
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(value);
  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand('copy');
  textarea.remove();
  if (!copied) throw new Error('Clipboard access is unavailable');
}

export async function downloadLicFile(client, partitionId) {
  const payload = createLicensePayload(client, partitionId);
  const content = `${JSON.stringify(payload, null, 2)}\n`;
  const blob = new Blob([content], { type: 'application/octet-stream' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = 'querygrid-license.lic';
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export function createLicensePayload(client, partitionId) {
  if (!client?.id || !client?.licenseKey) throw new Error('License information is unavailable');
  if (!Number.isInteger(client.allocatedCounters) || client.allocatedCounters < 1) {
    throw new Error('License allocated counters must be a positive integer');
  }
  const payload = {
    format: 'querygrid-license',
    version: LICENSE_VERSION,
    licenseId: client.id,
    licenseKey: client.licenseKey,
    maxCounters: client.allocatedCounters
  };
  if (client.keyStandard === 'FLOATING') {
    if (!partitionId) throw new Error('Partition ID is required for a FLOATING license');
    const query = new URLSearchParams({ client_id: client.id });
    payload.authorizationUrl = `${apiBase}/licenses/${encodeURIComponent(partitionId)}/getcertificate?${query}&client_secret=<client_secret>`;
  }
  return payload;
}
