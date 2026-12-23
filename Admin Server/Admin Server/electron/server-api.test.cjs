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

async function withSignedInClient(run) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'querygrid-client-'))
  const previousConfig = process.env.QUERYGRID_SERVER_INFO
  const previousFetch = globalThis.fetch
  const calls = []
  let respond = () => new Response('{}', { headers: { 'Content-Type': 'application/json' } })
  try {
    const configFile = path.join(directory, 'qgServerInfo.json')
    await writeFile(configFile, JSON.stringify({ testdoc: { port: 8081, admin_server: 'installed' } }))
    process.env.QUERYGRID_SERVER_INFO = configFile
    globalThis.fetch = async (url, options = {}) => {
      const route = new URL(url).pathname
      calls.push({ route, method: options.method || 'GET', headers: options.headers || {}, body: options.body })
      if (route === '/csrf') return Response.json({ headerName: 'X-CSRF-TOKEN', token: 't1' })
      if (route === '/login') return Response.json({ authenticated: true, repository: 'testdoc', username: 'admin' })
      return respond(route, options)
    }
    const { createServerClient } = require('./server-api.cjs')
    const client = createServerClient()
    await client.login({ docbase: 'testdoc', username: 'admin', password: 'pw' })
    calls.length = 0
    await run({ client, calls, setResponder: responder => { respond = responder } })
  } finally {
    globalThis.fetch = previousFetch
    if (previousConfig === undefined) delete process.env.QUERYGRID_SERVER_INFO
    else process.env.QUERYGRID_SERVER_INFO = previousConfig
    await rm(directory, { recursive: true, force: true })
  }
}

test('license sync posts to the single and all-license routes with the CSRF header', async () => {
  await withSignedInClient(async ({ client, calls, setResponder }) => {
    setResponder(route => Response.json(route.endsWith('/l1/sync') ? { objectId: 'l1', status: 'VALID' } : []))
    assert.deepEqual(await client.syncLicenses('l1'), { objectId: 'l1', status: 'VALID' })
    assert.deepEqual(await client.syncLicenses(null), [])
    const posts = calls.filter(call => call.route !== '/csrf')
    assert.deepEqual(posts.map(call => `${call.method} ${call.route}`), ['POST /api/licenses/l1/sync', 'POST /api/licenses/sync'])
    assert.ok(posts.every(call => call.headers['X-CSRF-TOKEN'] === 't1'))
    await assert.rejects(client.syncLicenses('../x'), /Invalid license record ID/)
  })
})

test('crud creates records with POST and no record ID and surfaces validation errors', async () => {
  await withSignedInClient(async ({ client, calls, setResponder }) => {
    setResponder(() => Response.json({ objectId: 'u1', username: 'new' }, { status: 201 }))
    const created = await client.crud({ resource: 'users', method: 'POST', data: { username: 'new' } })
    assert.equal(created.status, 201)
    const post = calls.find(call => call.method === 'POST')
    assert.equal(post.route, '/api/users')
    assert.equal(post.body, JSON.stringify({ username: 'new' }))
    await assert.rejects(client.crud({ resource: 'users', method: 'POST', objectId: 'u1', data: {} }), /without a record ID/)
    await assert.rejects(client.crud({ resource: 'users', method: 'PUT', data: {} }), /record ID is required/)
    setResponder(() => Response.json({ error: 'login_name already exists in this repository' }, { status: 400 }))
    await assert.rejects(client.crud({ resource: 'users', method: 'POST', data: {} }), /login_name already exists/)
    setResponder(() => Response.json({ timestamp: 'x', status: 500, error: 'Internal Server Error' }, { status: 500 }))
    await assert.rejects(client.crud({ resource: 'users', method: 'POST', data: {} }), /HTTP 500/)
  })
})
