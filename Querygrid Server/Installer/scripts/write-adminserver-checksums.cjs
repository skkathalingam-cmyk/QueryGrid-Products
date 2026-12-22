#!/usr/bin/env node
// Records the sha256 of each setup file in adminserver_win.zip so the packaged installer only runs that exact build.
//   node scripts/write-adminserver-checksums.cjs <path-to-adminserver_win.zip | extracted folder>
//   node scripts/write-adminserver-checksums.cjs --check     (fails when the manifest is missing or incomplete)
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const extractZip = require('extract-zip');
const { CHECKSUM_MANIFEST_NAME, readChecksumManifest, buildChecksumManifest } = require('../src/main/bundleIntegrity');

const manifestPath = path.join(__dirname, '..', 'buildResources', CHECKSUM_MANIFEST_NAME);

async function main() {
  const [source] = process.argv.slice(2);
  if (!source) {
    throw new Error('Usage: write-adminserver-checksums.cjs <adminserver_win.zip | folder> | --check');
  }
  if (source === '--check') {
    await readChecksumManifest(manifestPath);
    console.log(`Admin Server checksum manifest OK: ${manifestPath}`);
    return;
  }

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
    console.log(`Wrote ${manifestPath}`);
    for (const [name, hash] of Object.entries(manifest.files)) console.log(`  ${hash}  ${name}`);
  } finally {
    if (staging) await fs.rm(staging, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
