const { isAllowedAuthorizationUrl } = require('./url-policy.cjs')

// QGLS writes this placeholder into generic license downloads because the client secret is shown only once.
const SECRET_PLACEHOLDER = /<client_secret>|%3Cclient_secret%3E/gi

function isIncompleteAuthorizationUrl(value) {
  return typeof value === 'string' && new RegExp(SECRET_PLACEHOLDER.source, 'i').test(value)
}

function completeAuthorizationUrl(authorizationUrl, clientSecret) {
  if (!isIncompleteAuthorizationUrl(authorizationUrl)) return authorizationUrl
  if (typeof clientSecret !== 'string' || !clientSecret.trim() || clientSecret.length > 1024) {
    throw new Error('Enter the client secret issued by the Licensing Service to complete the authorization URL.')
  }
  const encodedSecret = encodeURIComponent(clientSecret.trim())
  return authorizationUrl.replace(SECRET_PLACEHOLDER, () => encodedSecret)
}

function parseIsoDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value))
  if (!match) return null
  const [year, month, day] = match.slice(1).map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? { year, month, day } : null
}

// expiryDate is exclusive: the license is no longer valid on that local calendar date.
function expiryUpdates(expiryDate, today = new Date()) {
  const parts = parseIsoDate(expiryDate)
  if (!parts) throw new Error('The license expiryDate must be a valid yyyy-MM-dd date.')
  const pad = value => String(value).padStart(2, '0')
  const todayIso = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
  return {
    licenseExpiration: `${pad(parts.day)}-${pad(parts.month)}-${parts.year}`,
    isExpired: todayIso >= expiryDate,
  }
}

function validateAuthorizationUrl(value, source) {
  if (value == null) return null
  if (typeof value !== 'string') throw new Error(`The ${source} authorizationUrl must be a string.`)
  const authorizationUrl = value.trim()
  if (!authorizationUrl) return null
  if (authorizationUrl.length > 4096) {
    throw new Error(`The ${source} authorizationUrl must not exceed 4096 characters.`)
  }
  let parsed
  try { parsed = new URL(authorizationUrl) }
  catch { throw new Error(`The ${source} authorizationUrl must be a valid URL.`) }
  if (!isAllowedAuthorizationUrl(parsed)) {
    throw new Error(`The ${source} authorizationUrl must use HTTPS, or HTTP on localhost.`)
  }
  return authorizationUrl
}

// Validates a QueryGrid license file or certificate (contract C1) and maps it to license record updates.
// partitionId and expiryDate are optional so files produced before they were introduced still import.
function licenseUpdatesFromDocument(document, { source = 'license file', requireVersion = true,
  requireMaxCounters = true, today = new Date() } = {}) {
  if (!document || typeof document !== 'object' || Array.isArray(document) || document.format !== 'querygrid-license') {
    throw new Error(`The ${source} is not a QueryGrid license ${source === 'certificate' ? 'certificate' : 'file'}.`)
  }
  if (requireVersion && document.version !== 27.1) {
    throw new Error(`The ${source} must use the QueryGrid license format version 27.1.`)
  }
  if (typeof document.licenseId !== 'string' || !document.licenseId.trim() || document.licenseId.trim().length > 128) {
    throw new Error(`The ${source} must contain a valid service licenseId.`)
  }
  if (typeof document.licenseKey !== 'string' || !document.licenseKey.trim() || document.licenseKey.trim().length > 64) {
    throw new Error(`The ${source} must contain a licenseKey of 1 to 64 characters.`)
  }
  const updates = { licenseKey: document.licenseKey.trim(), externalLicenseId: document.licenseId.trim() }
  if (document.maxCounters != null || requireMaxCounters) {
    if (!Number.isInteger(document.maxCounters) || document.maxCounters < 0 || document.maxCounters > 2147483647) {
      throw new Error(`The ${source} must contain a non-negative 32-bit integer maxCounters value.`)
    }
    updates.maxCounters = document.maxCounters
  }
  if (document.partitionId != null && (typeof document.partitionId !== 'string'
      || !document.partitionId.trim() || document.partitionId.length > 128)) {
    throw new Error(`The ${source} partitionId must be a string of 1 to 128 characters.`)
  }
  if (document.expiryDate != null) {
    if (typeof document.expiryDate !== 'string' || !parseIsoDate(document.expiryDate)) {
      throw new Error(`The ${source} expiryDate must be a valid yyyy-MM-dd date.`)
    }
    Object.assign(updates, expiryUpdates(document.expiryDate, today))
  }
  return { updates, authorizationUrl: validateAuthorizationUrl(document.authorizationUrl, source),
    partitionId: document.partitionId?.trim() || null }
}

module.exports = { isIncompleteAuthorizationUrl, completeAuthorizationUrl, parseIsoDate, expiryUpdates,
  validateAuthorizationUrl, licenseUpdatesFromDocument }
