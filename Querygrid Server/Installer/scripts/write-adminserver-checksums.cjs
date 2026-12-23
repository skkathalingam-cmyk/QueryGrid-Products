#!/usr/bin/env node
// Records the sha256 of each setup file in adminserver_win.zip so the packaged installer only runs that exact build.
//   node scripts/write-adminserver-checksums.cjs <path-to-adminserver_win.zip | extracted folder>
//   node scripts/write-adminserver-checksums.cjs --check     (fails when the manifest is missing or incomplete)
//   node scripts/write-adminserver-checksums.cjs --auto      (used by dist*: regenerates the manifest from the bundle in
//        ADMINSERVER_BUNDLE (zip or folder) or buildResources/adminserver_win.zip when present, then runs --check)
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const extractZip = require('extract-zip');
const { CHECKSUM_MANIFEST_NAME, readChecksumManifest, buildChecksumManifest } = require('../src/main/bundleIntegrity');

const buildResourcesDirectory = path.join(__dirname, '..', 'buildResources');
const defaultManifestPath = path.join(buildResourcesDirectory, CHECKSUM_MANIFEST_NAME);
const defaultBundlePath = path.join(buildResourcesDirectory, 'adminserver_win.zip');

async function exists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function writeManifest(source, manifestPath = defaultManifestPath, log = console.log) {
  const sourcePath = path.resolve(source);
  const stat = await fs.stat(sourcePath);
  let directory = sourcePath;
  let staging;
  if (stat.isFile()) {
    staging = await fs.mkdtemp(path.join(os.tmpdir(), 'qg-adminserver-checksums-'));
    await extractZip(sourcePath, { dir: staging });
    directory = staging;
  }
  try {
    const manifest = await buildChecksumManifest(directory);
    await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    log(`Wrote ${manifestPath} from ${sourcePath}`);
    for (const [name, hash] of Object.entries(manifest.files)) log(`  ${hash}  ${name}`);
    return manifest;
  } finally {
    if (staging) await fs.rm(staging, { recursive: true, force: true });
  }
}

async function checkManifest(manifestPath = defaultManifestPath, log = console.log) {
  const manifest = await readChecksumManifest(manifestPath);
  log(`Admin Server checksum manifest OK: ${manifestPath}`);
  return manifest;
}

// Regenerates the manifest when a bundle is available so every release ships checksums of the bundle it was built with.
async function autoManifest({
  env = process.env,
  bundlePath = defaultBundlePath,
  manifestPath = defaultManifestPath,
  log = console.log,
} = {}) {
  const configuredBundle = env.ADMINSERVER_BUNDLE && env.ADMINSERVER_BUNDLE.trim();
  if (configuredBundle) {
    if (!(await exists(configuredBundle))) {
      throw new Error(`ADMINSERVER_BUNDLE points to ${configuredBundle}, which does not exist.`);
    }
    await writeManifest(configuredBundle, manifestPath, log);
  } else if (await exists(bundlePath)) {
    await writeManifest(bundlePath, manifestPath, log);
  } else if (await exists(manifestPath)) {
    log(`No Admin Server bundle found (ADMINSERVER_BUNDLE unset, ${bundlePath} missing); using the existing manifest.`);
  } else {
    throw new Error(
      `No Admin Server checksum manifest at ${manifestPath} and no bundle to generate it from. `
      + `Set ADMINSERVER_BUNDLE to the adminserver_win.zip (or extracted folder) being shipped, or place it at ${bundlePath}.`
    );
  }
  return checkManifest(manifestPath, log);
}

async function main() {
  const [source] = process.argv.slice(2);
  if (!source) {
    throw new Error('Usage: write-adminserver-checksums.cjs <adminserver_win.zip | folder> | --check | --auto');
  }
  if (source === '--check') {
    await checkManifest();
    return;
  }
  if (source === '--auto') {
    await autoManifest();
    return;
  }
  await writeManifest(source);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { writeManifest, checkManifest, autoManifest };
