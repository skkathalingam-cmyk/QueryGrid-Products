const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

// Certificate requests carry the client secret, so plain HTTP is only accepted when it never leaves this machine.
function isAllowedAuthorizationUrl(url) {
  if (url.protocol === 'https:') return true
  return url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname.toLowerCase())
}

module.exports = { isAllowedAuthorizationUrl }
