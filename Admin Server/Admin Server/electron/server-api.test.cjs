const assert = require('node:assert/strict')
const { mkdtemp, rm, writeFile } = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')

test('missing admin_server has the same installation status as not installed', async () => {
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
      { name: 'LSdocbase', port: 9000, baseUrl: 'http://127.0.0.1:9000', installation: 'not installed' },
      { name: 'testdoc', port: 8081, baseUrl: 'http://127.0.0.1:8081', installation: 'installed' },
      { name: 'testenv', port: 8080, baseUrl: 'http://127.0.0.1:8080', installation: 'not installed' },
    ])
  } finally {
    if (previousConfig === undefined) delete process.env.QUERYGRID_SERVER_INFO
    else process.env.QUERYGRID_SERVER_INFO = previousConfig
    await rm(directory, { recursive: true, force: true })
  }
})
