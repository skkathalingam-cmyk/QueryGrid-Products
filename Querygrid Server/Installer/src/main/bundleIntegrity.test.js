const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
  ADMIN_SETUP_FILE_NAMES, buildChecksumManifest, readChecksumManifest, verifySetupFile,
} = require('./bundleIntegrity');

async function withBundle(run) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'qg-bundle-integrity-'));
  try {
    await fs.mkdir(path.join(directory, 'nested'));
    await fs.writeFile(path.join(directory, ADMIN_SETUP_FILE_NAMES[0]), 'admin server setup');
    await fs.writeFile(path.join(directory, 'nested', ADMIN_SETUP_FILE_NAMES[1]), 'configurator setup');
    await run(directory);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

test('setup files are only accepted when they match the packaged checksums', async () => {
  await withBundle(async (directory) => {
    const manifestPath = path.join(directory, 'adminserver-checksums.json');
    await fs.writeFile(manifestPath, JSON.stringify(await buildChecksumManifest(directory)));
    const manifest = await readChecksumManifest(manifestPath);
    const setupPath = path.join(directory, ADMIN_SETUP_FILE_NAMES[0]);

    await verifySetupFile(setupPath, ADMIN_SETUP_FILE_NAMES[0], manifest);

    await fs.writeFile(setupPath, 'admin server setup with a payload');
    await assert.rejects(verifySetupFile(setupPath, ADMIN_SETUP_FILE_NAMES[0], manifest), /does not match the checksum/);
    await assert.rejects(verifySetupFile(setupPath, 'Unknown Setup.exe', manifest), /No known checksum/);
  });
});

test('a missing or incomplete checksum manifest is refused', async () => {
  await withBundle(async (directory) => {
    const manifestPath = path.join(directory, 'adminserver-checksums.json');
    await assert.rejects(readChecksumManifest(manifestPath), /could not be read/);

    await fs.writeFile(manifestPath, JSON.stringify({ algorithm: 'sha256', files: { [ADMIN_SETUP_FILE_NAMES[0]]: 'a'.repeat(64) } }));
    await assert.rejects(readChecksumManifest(manifestPath), /no valid sha256 checksum/);
  });
});
