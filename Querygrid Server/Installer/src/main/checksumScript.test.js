const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { ADMIN_SETUP_FILE_NAMES } = require('./bundleIntegrity');
const { autoManifest } = require('../../scripts/write-adminserver-checksums.cjs');

async function withTempDir(run) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'qg-checksum-auto-'));
  try {
    await run(directory);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

async function makeBundleFolder(directory, contents) {
  const bundle = path.join(directory, 'bundle');
  await fs.mkdir(path.join(bundle, 'apps'), { recursive: true });
  for (const name of ADMIN_SETUP_FILE_NAMES) {
    await fs.writeFile(path.join(bundle, 'apps', name), `${contents}:${name}`);
  }
  return bundle;
}

const quiet = () => {};

test('--auto regenerates the manifest from ADMINSERVER_BUNDLE', async () => {
  await withTempDir(async (directory) => {
    const manifestPath = path.join(directory, 'adminserver-checksums.json');
    const bundle = await makeBundleFolder(directory, 'v1');
    const first = await autoManifest({ env: { ADMINSERVER_BUNDLE: bundle }, bundlePath: path.join(directory, 'none.zip'), manifestPath, log: quiet });

    await makeBundleFolder(directory, 'v2');
    const second = await autoManifest({ env: { ADMINSERVER_BUNDLE: bundle }, bundlePath: path.join(directory, 'none.zip'), manifestPath, log: quiet });
    assert.notDeepEqual(first.files, second.files);
    assert.deepEqual(JSON.parse(await fs.readFile(manifestPath, 'utf8')), second);
  });
});

test('--auto falls back to the default bundle path, then to an existing manifest', async () => {
  await withTempDir(async (directory) => {
    const manifestPath = path.join(directory, 'adminserver-checksums.json');
    const bundle = await makeBundleFolder(directory, 'v1');
    const generated = await autoManifest({ env: {}, bundlePath: bundle, manifestPath, log: quiet });

    const reused = await autoManifest({ env: {}, bundlePath: path.join(directory, 'missing.zip'), manifestPath, log: quiet });
    assert.deepEqual(reused, generated);
  });
});

test('--auto fails clearly when neither a manifest nor a bundle exists', async () => {
  await withTempDir(async (directory) => {
    const options = { bundlePath: path.join(directory, 'missing.zip'), manifestPath: path.join(directory, 'adminserver-checksums.json'), log: quiet };
    await assert.rejects(autoManifest({ ...options, env: {} }), /no bundle to generate it from.*ADMINSERVER_BUNDLE/);
    await assert.rejects(autoManifest({ ...options, env: { ADMINSERVER_BUNDLE: path.join(directory, 'nope.zip') } }), /does not exist/);
  });
});
