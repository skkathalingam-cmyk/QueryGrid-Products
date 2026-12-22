const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const { getDocbasePorts, buildSchemaDropArguments, runAdminServerSchemaDrop } = require('./configuratorService')
const { assertNotUserWritable } = require('./fsSecurity')

test('refuses to run scripts that ordinary users can modify', { skip: process.platform !== 'win32' }, async () => {
  const acl = {
    'c:\\qg\\tomcat\\bin': 'C:\\qg\\tomcat\\bin NT AUTHORITY\\Authenticated Users:(I)(OI)(CI)(M)\r\n BUILTIN\\Administrators:(I)(OI)(CI)(F)',
    'c:\\qg\\tomcat\\bin\\stopserver.bat': 'C:\\qg\\tomcat\\bin\\stopServer.bat BUILTIN\\Users:(I)(RX)\r\n BUILTIN\\Administrators:(I)(F)',
  }
  const inspect = async (target) => ({ stdout: acl[target.toLowerCase()] })
  await assert.rejects(assertNotUserWritable(['C:\\qg\\tomcat\\bin\\stopServer.bat'], { inspect }),
    /C:\\qg\\tomcat\\bin can be modified by NT AUTHORITY\\Authenticated Users/)

  acl['c:\\qg\\tomcat\\bin'] = 'C:\\qg\\tomcat\\bin BUILTIN\\Users:(OI)(CI)(RX)\r\n BUILTIN\\Administrators:(OI)(CI)(F)'
  await assertNotUserWritable(['C:\\qg\\tomcat\\bin\\stopServer.bat'], { inspect })
})

function fakeJava(script) {
  const calls = []
  const spawnProcess = (command, args, options) => {
    const child = new EventEmitter()
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    child.exitCode = null
    child.killed = false
    child.kill = () => {
      child.killed = true
      setImmediate(() => { child.exitCode = 1; child.emit('exit', 1) })
    }
    calls.push({ command, args, options, child })
    setImmediate(() => script(child))
    return child
  }
  return { spawnProcess, calls }
}

test('docbase ports include the Licensing Service port', () => {
  assert.deepEqual(getDocbasePorts({ port: 9000, LSPort: 8443 }), [9000, 8443])
  assert.deepEqual(getDocbasePorts({ port: 9000 }), [9000])
  assert.deepEqual(getDocbasePorts(undefined), [])
})

test('schema drop runs only adminserver.jar and overrides config for that run', () => {
  const args = buildSchemaDropArguments('C:\\qg\\serverapps\\adminserver.jar')
  assert.deepEqual(args.slice(0, 2), ['-jar', 'C:\\qg\\serverapps\\adminserver.jar'])
  assert.ok(args.includes('--spring.jpa.hibernate.ddl-auto=drop'))
  assert.ok(args.includes('--server.port=0'))
  assert.ok(args.includes('--system.user.name='))
})

test('schema drop succeeds once the application has started and is then stopped', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'qg-drop-'))
  try {
    const { spawnProcess, calls } = fakeJava((child) => {
      child.stdout.emit('data', Buffer.from('HHH000476: Executing script\nStarted AdminServerApplication in 4.2 seconds\n'))
    })
    const result = await runAdminServerSchemaDrop({
      javaExecutable: 'java', jarPath: path.join(directory, 'adminserver.jar'), logPath: path.join(directory, 'drop.log'), spawnProcess,
    })
    assert.match(result.reason, /started/)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].child.killed, true)
  } finally {
    await fs.rm(directory, { recursive: true, force: true })
  }
})

test('schema drop fails when the application exits with an error', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'qg-drop-'))
  try {
    const { spawnProcess } = fakeJava((child) => {
      child.stderr.emit('data', Buffer.from('Communications link failure\n'))
      child.exitCode = 1
      child.emit('exit', 1)
    })
    await assert.rejects(runAdminServerSchemaDrop({
      javaExecutable: 'java', jarPath: path.join(directory, 'adminserver.jar'), logPath: path.join(directory, 'drop.log'), spawnProcess,
    }), /exit code 1/)
  } finally {
    await fs.rm(directory, { recursive: true, force: true })
  }
})
