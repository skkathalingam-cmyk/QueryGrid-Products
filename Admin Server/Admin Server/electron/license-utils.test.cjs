const assert = require('node:assert/strict')
const test = require('node:test')
const { completeAuthorizationUrl, expiryUpdates, isIncompleteAuthorizationUrl, licenseUpdatesFromDocument } = require('./license-utils.cjs')

const base = 'http://127.0.0.1:8443/qg-ls/licenses/p1/getcertificate?client_id=c1&client_secret='

test('authorization URLs with the raw or encoded secret placeholder are incomplete', () => {
  assert.ok(isIncompleteAuthorizationUrl(`${base}<client_secret>`))
  assert.ok(isIncompleteAuthorizationUrl(`${base}%3Cclient_secret%3E`))
  assert.ok(isIncompleteAuthorizationUrl(`${base}%3cCLIENT_SECRET%3e`))
  assert.ok(!isIncompleteAuthorizationUrl(`${base}s3cret`))
  assert.ok(!isIncompleteAuthorizationUrl(null))
})

test('the client secret is URL-encoded into every placeholder', () => {
  assert.equal(completeAuthorizationUrl(`${base}<client_secret>`, ' a+b/c= '), `${base}a%2Bb%2Fc%3D`)
  assert.equal(completeAuthorizationUrl(`${base}%3Cclient_secret%3E&x=<client_secret>`, 'a&b'), `${base}a%26b&x=a%26b`)
  assert.equal(completeAuthorizationUrl(`${base}kept`, 'ignored'), `${base}kept`)
  assert.throws(() => completeAuthorizationUrl(`${base}<client_secret>`, '  '), /client secret/)
})

test('expiryDate maps to the same calendar date and is exclusive', () => {
  const today = new Date(2027, 0, 31, 23, 30)
  assert.deepEqual(expiryUpdates('2027-02-01', today), { licenseExpiration: '01-02-2027', isExpired: false })
  assert.deepEqual(expiryUpdates('2027-01-31', today), { licenseExpiration: '31-01-2027', isExpired: true })
  assert.deepEqual(expiryUpdates('2026-12-31', today), { licenseExpiration: '31-12-2026', isExpired: true })
  assert.throws(() => expiryUpdates('2027-02-30', today), /yyyy-MM-dd/)
  assert.throws(() => expiryUpdates('31-01-2027', today), /yyyy-MM-dd/)
})

test('license files map partition expiry and still accept older files without it', () => {
  const file = { format: 'querygrid-license', version: 27.1, licenseId: ' c1 ', licenseKey: 'KEY', maxCounters: 5 }
  const today = new Date(2027, 0, 15)
  assert.deepEqual(licenseUpdatesFromDocument(file, { today }), { authorizationUrl: null, partitionId: null,
    updates: { licenseKey: 'KEY', externalLicenseId: 'c1', maxCounters: 5 } })
  const current = licenseUpdatesFromDocument({ ...file, partitionId: 'p1', expiryDate: '2027-01-31',
    authorizationUrl: `${base}<client_secret>` }, { today })
  assert.equal(current.partitionId, 'p1')
  assert.equal(current.authorizationUrl, `${base}<client_secret>`)
  assert.deepEqual(current.updates, { licenseKey: 'KEY', externalLicenseId: 'c1', maxCounters: 5,
    licenseExpiration: '31-01-2027', isExpired: false })
  assert.throws(() => licenseUpdatesFromDocument({ ...file, expiryDate: '2027-13-01' }), /expiryDate/)
  assert.throws(() => licenseUpdatesFromDocument({ ...file, partitionId: 7 }), /partitionId/)
  assert.throws(() => licenseUpdatesFromDocument({ ...file, authorizationUrl: 'http://example.com/x' }), /HTTPS/)
  assert.throws(() => licenseUpdatesFromDocument({ ...file, version: 27 }), /version 27.1/)
})

test('certificates may omit version and maxCounters', () => {
  const { updates } = licenseUpdatesFromDocument({ format: 'querygrid-license', licenseId: 'c1', licenseKey: 'K',
    expiryDate: '2020-01-01' }, { source: 'certificate', requireVersion: false, requireMaxCounters: false })
  assert.deepEqual(updates, { licenseKey: 'K', externalLicenseId: 'c1', licenseExpiration: '01-01-2020', isExpired: true })
})
