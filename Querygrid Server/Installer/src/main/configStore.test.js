const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

async function withInstallBase(run) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'qg-installer-'));
  const previousProgramData = process.env.ProgramData;
  try {
    process.env.ProgramData = path.join(directory, 'ProgramData');
    const configStore = require('./configStore');
    await configStore.setInstallBase(path.join(directory, 'QG'));
    await run(configStore, directory);
  } finally {
    process.env.ProgramData = previousProgramData;
    await fs.rm(directory, { recursive: true, force: true });
  }
}

test('qgServerInfo.json is created empty at install time and left alone afterwards', async () => {
  await withInstallBase(async (configStore) => {
    const infoPath = await configStore.ensureQgServerInfoFile();
    assert.equal(await fs.readFile(infoPath, 'utf8'), '{}');
    await configStore.addDocbaseToQgServerInfo('doc1', 9000);
    await configStore.ensureQgServerInfoFile();
    assert.equal((await configStore.readQgServerInfo()).doc1.port, 9000);
  });
});

test('configuring licensing keeps the existing docbase status fields', async () => {
  await withInstallBase(async (configStore) => {
    await configStore.ensureQgServerInfoFile();
    await configStore.addDocbaseToQgServerInfo('LSdoc', 9000);
    await configStore.markDocbaseLicensingConfigured('LSdoc', 8500);
    assert.deepEqual((await configStore.readQgServerInfo()).LSdoc, {
      port: 9000,
      admin_server: 'not installed',
      qg_client: 'not installed',
      qgLS: 'configured',
      LSPort: 8500,
    });
  });
});

test('used ports include Licensing Service ports', () => {
  const { collectUsedPorts } = require('./configStore');
  assert.deepEqual(collectUsedPorts({
    doc1: { port: 9000, admin_server: 'installed' },
    LSdoc: { port: 9001, qgLS: 'configured', LSPort: 8443 },
  }), [
    { docbaseName: 'doc1', port: 9000, kind: 'server' },
    { docbaseName: 'LSdoc', port: 9001, kind: 'server' },
    { docbaseName: 'LSdoc', port: 8443, kind: 'licensing' },
  ]);
});

test('licensing target validation rejects shared docbases and port clashes', () => {
  const { validateLicensingTarget } = require('./configStore');
  const info = {
    withAdmin: { port: 9000, admin_server: 'installed' },
    LSdoc: { port: 9001, qgLS: 'configured', LSPort: 8443 },
    fresh: { port: 9002, admin_server: 'not installed' },
  };
  assert.match(validateLicensingTarget(info, 'withAdmin', 8500), /Admin Server installed/);
  assert.match(validateLicensingTarget(info, 'LSdoc', 8500), /already configured/);
  assert.match(validateLicensingTarget(info, 'missing', 8500), /was not found/);
  assert.match(validateLicensingTarget(info, 'fresh', 8443), /already used by docbase LSdoc \(licensing port\)/);
  assert.match(validateLicensingTarget(info, 'fresh', 9000), /already used by docbase withAdmin \(server port\)/);
  assert.match(validateLicensingTarget(info, 'fresh', 70000), /between 1 and 65535/);
  assert.equal(validateLicensingTarget(info, 'fresh', 8444), null);
});
