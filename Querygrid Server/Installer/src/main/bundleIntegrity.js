const crypto = require('crypto');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');

const CHECKSUM_MANIFEST_NAME = 'adminserver-checksums.json';
const ADMIN_SETUP_FILE_NAMES = [
  'QueryGrid Admin Server Setup 27.1.0.exe',
  'QueryGrid Admin Server Configurator Setup 27.1.0.exe',
];
const SHA256_PATTERN = /^[0-9a-f]{64}$/;

function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(filePath)
      .on('error', reject)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolve(hash.digest('hex')));
  });
}

async function readChecksumManifest(manifestPath) {
  let manifest;
  try {
    manifest = JSON.parse(await fsp.readFile(manifestPath, 'utf8'));
  } catch (error) {
    throw new Error(`The Admin Server checksum manifest could not be read from ${manifestPath}: ${error.message}`);
  }
  const files = manifest && manifest.algorithm === 'sha256' ? manifest.files : null;
  if (!files || typeof files !== 'object' || Array.isArray(files)) {
    throw new Error(`The Admin Server checksum manifest ${manifestPath} is not a sha256 manifest.`);
  }
  for (const name of ADMIN_SETUP_FILE_NAMES) {
    if (typeof files[name] !== 'string' || !SHA256_PATTERN.test(files[name])) {
      throw new Error(`The Admin Server checksum manifest has no valid sha256 checksum for ${name}.`);
    }
  }
  return manifest;
}

// Refuses to run a setup file unless it is byte-for-byte the build recorded when this installer was packaged.
async function verifySetupFile(setupPath, setupName, manifest) {
  const expected = manifest.files[setupName];
  if (!expected) {
    throw new Error(`No known checksum for ${setupName}; it will not be run.`);
  }
  const actual = await sha256File(setupPath);
  if (actual !== expected) {
    throw new Error(`${setupName} does not match the checksum shipped with this installer (expected ${expected}, found ${actual}). The Admin Server bundle may have been tampered with; it will not be run.`);
  }
  return actual;
}

async function buildChecksumManifest(directory) {
  const files = {};
  for (const name of ADMIN_SETUP_FILE_NAMES) {
    const filePath = await findFile(directory, name);
    if (!filePath) throw new Error(`${name} was not found under ${directory}.`);
    files[name] = await sha256File(filePath);
  }
  return { algorithm: 'sha256', files };
}

async function findFile(directory, fileName) {
  const entries = await fsp.readdir(directory, { withFileTypes: true });
  const match = entries.find((entry) => entry.isFile() && entry.name.toLowerCase() === fileName.toLowerCase());
  if (match) return path.join(directory, match.name);
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const found = await findFile(path.join(directory, entry.name), fileName);
      if (found) return found;
    }
  }
  return null;
}

module.exports = {
  CHECKSUM_MANIFEST_NAME,
  ADMIN_SETUP_FILE_NAMES,
  sha256File,
  readChecksumManifest,
  verifySetupFile,
  buildChecksumManifest,
};
