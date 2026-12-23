const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
  createRollback,
  snapshotFile,
  restoreFile,
  findTopmostMissingDirectory,
  removeTreeExcept,
  listNewEntries,
  dropDatabase,
  stageDirectoryForRemoval,
  restoreStagedDirectory,
  writeFilesWithRestore,
} = require('./rollback');

async function withTempDir(run) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'qg-rollback-'));
  try {
    await run(directory);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

function fakeConnection() {
  const queries = [];
  return {
    queries,
    escapeId: (name) => `\`${name.replace(/`/g, '``')}\``,
    query: async (sql, values) => { queries.push({ sql, values }); return [[]]; },
  };
}

test('rollback undoes steps in reverse order, logs each and keeps going past failures', async () => {
  const order = [];
  const logs = [];
  const rollback = createRollback(async (level, message) => logs.push(`${level} ${message}`));
  rollback.add('first', async () => order.push('first'));
  rollback.add('broken', async () => { throw new Error('disk gone'); });
  rollback.add('third', async () => order.push('third'));

  const failures = await rollback.run();
  assert.deepEqual(order, ['third', 'first']);
  assert.equal(failures.length, 1);
  assert.equal(failures[0].description, 'broken');
  assert.ok(logs.some((line) => line.startsWith('ERROR') && line.includes('broken') && line.includes('disk gone')));
  assert.ok(logs.some((line) => line === 'INFO Rollback: first.'));
  assert.equal(rollback.size, 0);
});

test('cleared rollback does nothing', async () => {
  let ran = false;
  const rollback = createRollback();
  rollback.add('step', async () => { ran = true; });
  rollback.clear();
  await rollback.run();
  assert.equal(ran, false);
});

test('file snapshots restore previous content or remove files that did not exist', async () => {
  await withTempDir(async (directory) => {
    const existing = path.join(directory, 'installLocation.txt');
    const missing = path.join(directory, 'new.json');
    await fs.writeFile(existing, 'D:\\Old');
    const existingSnapshot = await snapshotFile(existing);
    const missingSnapshot = await snapshotFile(missing);
    await fs.writeFile(existing, 'E:\\New');
    await fs.writeFile(missing, '{}');

    await restoreFile(existingSnapshot);
    await restoreFile(missingSnapshot);
    assert.equal(await fs.readFile(existing, 'utf8'), 'D:\\Old');
    await assert.rejects(fs.access(missing), { code: 'ENOENT' });
  });
});

test('topmost missing directory never reaches above the install base', async () => {
  await withTempDir(async (directory) => {
    const base = path.join(directory, 'QueryGrid');
    const target = path.join(base, 'product', '27.1', 'install');
    assert.equal(await findTopmostMissingDirectory(base, target), base);
    await fs.mkdir(path.join(base, 'product'), { recursive: true });
    assert.equal(await findTopmostMissingDirectory(base, target), path.join(base, 'product', '27.1'));
    await fs.mkdir(target, { recursive: true });
    assert.equal(await findTopmostMissingDirectory(base, target), null);
    await assert.rejects(findTopmostMissingDirectory(base, directory), /is not inside/);
  });
});

test('removing a created tree keeps the log directory', async () => {
  await withTempDir(async (directory) => {
    const root = path.join(directory, 'QueryGrid');
    const logs = path.join(root, 'product', '27.1', 'logs');
    await fs.mkdir(path.join(root, 'product', '27.1', 'install'), { recursive: true });
    await fs.mkdir(logs, { recursive: true });
    await fs.writeFile(path.join(logs, 'server_install.log'), 'failed');
    await fs.writeFile(path.join(root, 'product', '27.1', 'QueryGrid Server.lnk'), 'x');

    await removeTreeExcept(root, logs);
    assert.deepEqual(await fs.readdir(path.join(root, 'product', '27.1')), ['logs']);
    assert.equal(await fs.readFile(path.join(logs, 'server_install.log'), 'utf8'), 'failed');

    await removeTreeExcept(path.join(directory, 'other'), logs);
    await removeTreeExcept(root, undefined);
    await assert.rejects(fs.access(root), { code: 'ENOENT' });
  });
});

test('only entries newly added by a bundle copy are reported for removal', async () => {
  await withTempDir(async (directory) => {
    const source = path.join(directory, 'staging');
    const destination = path.join(directory, 'install');
    await fs.mkdir(path.join(source, 'shared', 'nested'), { recursive: true });
    await fs.writeFile(path.join(source, 'shared', 'existing.txt'), 'new');
    await fs.writeFile(path.join(source, 'shared', 'added.txt'), 'new');
    await fs.writeFile(path.join(source, 'top.txt'), 'new');
    await fs.mkdir(path.join(destination, 'shared'), { recursive: true });
    await fs.writeFile(path.join(destination, 'shared', 'existing.txt'), 'user data');

    const created = (await listNewEntries(source, destination)).map((entry) => path.relative(destination, entry)).sort();
    assert.deepEqual(created, [path.join('shared', 'added.txt'), path.join('shared', 'nested'), 'top.txt'].sort());
    assert.deepEqual(await listNewEntries(source, path.join(directory, 'absent')), [path.resolve(directory, 'absent')]);
  });
});

test('dropDatabase escapes valid names and refuses anything else', async () => {
  const connection = fakeConnection();
  await dropDatabase(connection, 'docbase_meta_info');
  assert.equal(connection.queries[0].sql, 'DROP DATABASE IF EXISTS `docbase_meta_info`');
  await assert.rejects(dropDatabase(connection, 'x`; DROP DATABASE mysql; --'), /invalid name/);
  await assert.rejects(dropDatabase(connection, '../etc'), /invalid name/);
  assert.equal(connection.queries.length, 1);
});

test('a staged docbase folder can be restored before the database is dropped', async () => {
  await withTempDir(async (directory) => {
    const docbaseRoot = path.join(directory, 'config', 'doc1');
    await fs.mkdir(path.join(docbaseRoot, 'tomcat'), { recursive: true });
    await fs.writeFile(path.join(docbaseRoot, 'tomcat', 'marker'), 'keep');

    const staged = await stageDirectoryForRemoval(docbaseRoot);
    await assert.rejects(fs.access(docbaseRoot), { code: 'ENOENT' });
    await restoreStagedDirectory(staged);
    assert.equal(await fs.readFile(path.join(docbaseRoot, 'tomcat', 'marker'), 'utf8'), 'keep');
    assert.equal(await stageDirectoryForRemoval(path.join(directory, 'missing')), null);
  });
});

test('a failed second JSON write restores the first file', async () => {
  await withTempDir(async (directory) => {
    const databaseInfo = path.join(directory, 'serverDatabaseInfo.json');
    const serverInfo = path.join(directory, 'qgServerInfo.json');
    await fs.writeFile(databaseInfo, '{"port":9000}');
    await fs.writeFile(serverInfo, '{"doc1":{}}');

    await assert.rejects(writeFilesWithRestore([
      { filePath: databaseInfo, write: () => fs.writeFile(databaseInfo, '{"port":9000,"LSPort":8443}') },
      { filePath: serverInfo, write: async () => { throw new Error('qgServerInfo.json is locked'); } },
    ]), /locked/);
    assert.equal(await fs.readFile(databaseInfo, 'utf8'), '{"port":9000}');
    assert.equal(await fs.readFile(serverInfo, 'utf8'), '{"doc1":{}}');

    await writeFilesWithRestore([
      { filePath: databaseInfo, write: () => fs.writeFile(databaseInfo, 'a') },
      { filePath: serverInfo, write: () => fs.writeFile(serverInfo, 'b') },
    ]);
    assert.equal(await fs.readFile(databaseInfo, 'utf8'), 'a');
    assert.equal(await fs.readFile(serverInfo, 'utf8'), 'b');
  });
});
