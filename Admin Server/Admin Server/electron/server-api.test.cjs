const assert = require('node:assert/strict')
const { mkdir, mkdtemp, rm, writeFile } = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')

test('licensing-service docbases are not offered for Admin Server sign-in', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'querygrid-docbases-'))
  const previousConfig = process.env.QUERYGRID_SERVER_INFO
  try {
    const configFile = path.join(directory, 'qgServerInfo.json')
    await writeFile(configFile, JSON.stringify({
      testdoc: { port: 8081, admin_server: 'installed', qg_client: 'not installed' },
      testenv: { port: 8080, admin_server: 'not installed', qg_client: 'not installed' },
      LSdocbase: { qgLS: 'configured', port: 9000, LSPort: 8443 },
    }))
    process.env.QUERYGRID_SERVER_INFO = configFile
    const { getDocbases } = require('./server-api.cjs')

    assert.deepEqual(await getDocbases(), [
      { name: 'testdoc', port: 8081, baseUrl: 'http://127.0.0.1:8081', installation: 'installed' },
      { name: 'testenv', port: 8080, baseUrl: 'http://127.0.0.1:8080', installation: 'not installed' },
    ])
  } finally {
    if (previousConfig === undefined) delete process.env.QUERYGRID_SERVER_INFO
    else process.env.QUERYGRID_SERVER_INFO = previousConfig
    await rm(directory, { recursive: true, force: true })
  }
})

test('docbases are read from the install location recorded by the Installer', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'querygrid-pointer-'))
  const previousConfig = process.env.QUERYGRID_SERVER_INFO
  const previousProgramData = process.env.ProgramData
  try {
    const installBase = path.join(directory, 'D-drive', 'QG')
    const configDirectory = path.join(installBase, 'product', '27.1', 'config')
    await mkdir(configDirectory, { recursive: true })
    await writeFile(path.join(configDirectory, 'qgServerInfo.json'), JSON.stringify({ custom: { port: 8090, admin_server: 'installed' } }))
    const programData = path.join(directory, 'ProgramData')
    await mkdir(path.join(programData, 'QueryGrid'), { recursive: true })
    await writeFile(path.join(programData, 'QueryGrid', 'installLocation.txt'), `${installBase}\r\n`)
    delete process.env.QUERYGRID_SERVER_INFO
    process.env.ProgramData = programData
    const { getDocbases, resolveServerInfoPath } = require('./server-api.cjs')

    assert.equal(resolveServerInfoPath(), path.join(configDirectory, 'qgServerInfo.json'))
    assert.deepEqual(await getDocbases(), [
      { name: 'custom', port: 8090, baseUrl: 'http://127.0.0.1:8090', installation: 'installed' },
    ])
  } finally {
    if (previousConfig === undefined) delete process.env.QUERYGRID_SERVER_INFO
    else process.env.QUERYGRID_SERVER_INFO = previousConfig
    process.env.ProgramData = previousProgramData
    await rm(directory, { recursive: true, force: true })
  }
})

test('authorization URLs allow plain HTTP only on loopback', () => {
  const { isAllowedAuthorizationUrl } = require('./url-policy.cjs')
  const allowed = url => isAllowedAuthorizationUrl(new URL(url))
  assert.ok(allowed('https://licenses.example.com/qg-ls/x'))
  assert.ok(allowed('http://127.0.0.1:8443/qg-ls/x'))
  assert.ok(allowed('http://LOCALHOST:8443/qg-ls/x'))
  assert.ok(allowed('http://[::1]:8443/qg-ls/x'))
  assert.ok(!allowed('http://licenses.example.com/qg-ls/x'))
  assert.ok(!allowed('http://127.0.0.1.example.com/qg-ls/x'))
  assert.ok(!allowed('file:///C:/secret.json'))
})
