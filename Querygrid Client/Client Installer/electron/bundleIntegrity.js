const crypto = require('crypto');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');

const CLIENT_BUNDLE_NAME = 'querygrid_client_win.zip';
const CHECKSUM_MANIFEST_NAME = 'client-bundle-checksums.json';
const CONFIGURATOR_SETUP_NAME = 'QueryGrid Client Configurator Setup 27.1.0.exe';
const PLUGIN_EXTENDER_SETUP_NAME = 'QueryGrid Plugin Extender Setup 27.1.0.exe';
const CLIENT_SETUP_FILE_NAMES = [CONFIGURATOR_SETUP_NAME, PLUGIN_EXTENDER_SETUP_NAME];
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

// The Configurator is mandatory in every bundle; the Plugin Extender is recorded only when the bundle ships it.
async function readChecksumManifest(manifestPath) {
  let manifest;
  try {
    manifest = JSON.parse(await fsp.readFile(manifestPath, 'utf8'));
  } catch (error) {
    throw new Error(`The client bundle checksum manifest could not be read from ${manifestPath}: ${error.message}`);
  }
  const files = manifest && manifest.algorithm === 'sha256' ? manifest.files : null;
  if (!files || typeof files !== 'object' || Array.isArray(files)) {
    throw new Error(`The client bundle checksum manifest ${manifestPath} is not a sha256 manifest.`);
  }
  for (const [name, hash] of Object.entries(files)) {
    if (!CLIENT_SETUP_FILE_NAMES.includes(name) || typeof hash !== 'string' || !SHA256_PATTERN.test(hash)) {
      throw new Error(`The client bundle checksum manifest has an invalid entry for ${name}.`);
    }
  }
  if (!files[CONFIGURATOR_SETUP_NAME]) {
    throw new Error(`The client bundle checksum manifest has no sha256 checksum for ${CONFIGURATOR_SETUP_NAME}.`);
  }
  return manifest;
}

// Refuses to copy a setup file unless it is byte-for-byte the build recorded when this installer was packaged.
async function verifySetupFile(setupPath, setupName, manifest) {
  const expected = manifest.files[setupName];
  if (!expected) {
    throw new Error(`No known checksum for ${setupName}; it will not be installed.`);
  }
  const actual = await sha256File(setupPath);
  if (actual !== expected) {
    throw new Error(`${setupName} does not match the checksum shipped with this installer (expected ${expected}, found ${actual}). The client bundle may have been tampered with; it will not be installed.`);
  }
  return actual;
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

async function buildChecksumManifest(directory) {
  const files = {};
  for (const name of CLIENT_SETUP_FILE_NAMES) {
    const filePath = await findFile(directory, name);
    if (filePath) {
      files[name] = await sha256File(filePath);
    } else if (name === CONFIGURATOR_SETUP_NAME) {
      throw new Error(`${name} was not found under ${directory}.`);
    }
  }
  return { algorithm: 'sha256', files };
}

module.exports = {
  CLIENT_BUNDLE_NAME,
  CHECKSUM_MANIFEST_NAME,
  CONFIGURATOR_SETUP_NAME,
  PLUGIN_EXTENDER_SETUP_NAME,
  CLIENT_SETUP_FILE_NAMES,
  sha256File,
  readChecksumManifest,
  verifySetupFile,
  findFile,
  buildChecksumManifest,
};
