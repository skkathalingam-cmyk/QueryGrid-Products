const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const { getDocbasePorts, buildSchemaDropArguments, runAdminServerSchemaDrop, replaceAdminServerFiles } = require('./configuratorService')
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

async function makeDocbase(directory) {
  const docbaseRoot = path.join(directory, 'doc1')
  await fs.mkdir(path.join(docbaseRoot, 'tomcat', 'serverapps'), { recursive: true })
  await fs.mkdir(path.join(docbaseRoot, 'admin_server'), { recursive: true })
  await fs.writeFile(path.join(docbaseRoot, 'tomcat', 'serverapps', 'adminserver.jar'), 'old jar')
  await fs.writeFile(path.join(docbaseRoot, 'admin_server', 'state.txt'), 'old state')
  const newJar = path.join(directory, 'new-adminserver.jar')
  await fs.writeFile(newJar, 'new jar')
  return { docbaseRoot, newJar, jarPath: path.join(docbaseRoot, 'tomcat', 'serverapps', 'adminserver.jar') }
}

test('a failed Admin Server install restores the previous jar and admin_server folder', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'qg-replace-'))
  try {
    const { docbaseRoot, newJar, jarPath } = await makeDocbase(directory)
    await assert.rejects(replaceAdminServerFiles({
      docbaseRoot,
      newJarPath: newJar,
      beforeCommit: async () => {
        assert.equal(await fs.readFile(jarPath, 'utf8'), 'new jar')
        throw new Error('qgServerInfo.json is locked')
      },
      log: () => {},
    }), /locked/)
    assert.equal(await fs.readFile(jarPath, 'utf8'), 'old jar')
    assert.equal(await fs.readFile(path.join(docbaseRoot, 'admin_server', 'state.txt'), 'utf8'), 'old state')
    assert.deepEqual((await fs.readdir(path.dirname(jarPath))).sort(), ['adminserver.jar'])
    assert.deepEqual((await fs.readdir(docbaseRoot)).sort(), ['admin_server', 'tomcat'])
  } finally {
    await fs.rm(directory, { recursive: true, force: true })
  }
})

test('a successful Admin Server install replaces the files and deletes the backups', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'qg-replace-'))
  try {
    const { docbaseRoot, newJar, jarPath } = await makeDocbase(directory)
    await replaceAdminServerFiles({ docbaseRoot, newJarPath: newJar, log: () => {} })
    assert.equal(await fs.readFile(jarPath, 'utf8'), 'new jar')
    assert.deepEqual(await fs.readdir(path.dirname(jarPath)), ['adminserver.jar'])
    assert.deepEqual(await fs.readdir(docbaseRoot), ['tomcat'])
  } finally {
    await fs.rm(directory, { recursive: true, force: true })
  }
})

test('Admin Server removal keeps the jar when the status update fails', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'qg-replace-'))
  try {
    const { docbaseRoot, jarPath } = await makeDocbase(directory)
    await assert.rejects(replaceAdminServerFiles({
      docbaseRoot,
      beforeCommit: async () => { throw new Error('No server information was found for doc1.') },
      log: () => {},
    }), /No server information/)
    assert.equal(await fs.readFile(jarPath, 'utf8'), 'old jar')
    assert.equal(await fs.readFile(path.join(docbaseRoot, 'admin_server', 'state.txt'), 'utf8'), 'old state')

    await replaceAdminServerFiles({ docbaseRoot, log: () => {} })
    assert.deepEqual(await fs.readdir(path.dirname(jarPath)), [])
    assert.deepEqual(await fs.readdir(docbaseRoot), ['tomcat'])
  } finally {
    await fs.rm(directory, { recursive: true, force: true })
  }
})