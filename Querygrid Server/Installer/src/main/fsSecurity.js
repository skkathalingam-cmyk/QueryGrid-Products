const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

const BROAD_PRINCIPALS = /^(BUILTIN\\Users|NT AUTHORITY\\Authenticated Users|Everyone|NT AUTHORITY\\INTERACTIVE)$/i;
const WRITE_RIGHTS = /\((?:[^)]*,)?(F|M|W|WD|AD|WDAC|WO|GA|GW|DC)(?:,[^)]*)?\)/;

function currentAccount() {
  return process.env.USERDOMAIN && process.env.USERNAME
    ? `${process.env.USERDOMAIN}\\${process.env.USERNAME}`
    : os.userInfo().username;
}

function isDriveRoot(target) {
  const resolved = path.resolve(target);
  return path.parse(resolved).root.toLowerCase() === resolved.toLowerCase() || /^[A-Za-z]:\\?$/.test(resolved);
}

// Parses `icacls <path>` output and returns the broad groups (Users, Authenticated Users, Everyone...) that may write.
function parseUnsafeWriters(icaclsOutput, target) {
  const writers = new Set();
  const normalizedTarget = path.resolve(target).toLowerCase();
  for (const rawLine of icaclsOutput.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || /^Successfully processed/i.test(line)) continue;
    if (line.toLowerCase().startsWith(normalizedTarget)) line = line.slice(normalizedTarget.length).trim();
    const separator = line.indexOf(':(');
    if (separator < 0) continue;
    const principal = line.slice(0, separator).trim();
    const rights = line.slice(separator + 1);
    // Inherit-only entries do not apply to the object itself, only to children created later.
    if (/\(IO\)/.test(rights)) continue;
    if (BROAD_PRINCIPALS.test(principal) && WRITE_RIGHTS.test(rights)) {
      writers.add(principal);
    }
  }
  return [...writers];
}

async function findUnsafeWriters(target) {
  if (process.platform !== 'win32') return [];
  const { stdout } = await execFileAsync('icacls.exe', [target], { windowsHide: true });
  return parseUnsafeWriters(stdout, target);
}

// Administrators, SYSTEM and the installing account get full control; other users may only read and execute.
// Children that inherit pick this up automatically; folders that were explicitly locked down (docbase conf) keep their ACL.
async function secureDirectory(target) {
  if (process.platform !== 'win32') {
    await fs.chmod(target, 0o755);
    return;
  }
  if (isDriveRoot(target)) {
    throw new Error(`Refusing to change permissions on drive root ${target}. Choose a dedicated installation folder.`);
  }
  try {
    await execFileAsync('icacls.exe', [target, '/setowner', '*S-1-5-32-544', '/Q'], { windowsHide: true });
  } catch {
    // Taking ownership needs elevation; the restricted DACL below still applies.
  }
  await execFileAsync('icacls.exe', [
    target,
    '/inheritance:r',
    '/grant:r', '*S-1-5-32-544:(OI)(CI)F',
    '/grant:r', '*S-1-5-18:(OI)(CI)F',
    '/grant:r', `${currentAccount()}:(OI)(CI)F`,
    '/grant:r', '*S-1-5-32-545:(OI)(CI)RX',
    '/Q',
  ], { windowsHide: true });
}

// The recursive uninstall delete must only ever target a real QueryGrid installation folder. Creating the marker
// file requires write access to the folder, so a redirected pointer cannot aim the delete at a folder the attacker can't write.
async function assertQueryGridInstallBase(installBase, serverVersion) {
  if (!installBase || !path.isAbsolute(installBase) || isDriveRoot(installBase)) {
    throw new Error(`Refusing to delete ${installBase || '(empty path)'}: it is not a dedicated QueryGrid installation folder.`);
  }
  const marker = path.join(installBase, 'product', serverVersion, 'server', 'config', 'querygrid_server.config.properties');
  try {
    await fs.access(marker);
  } catch {
    throw new Error(`Refusing to delete ${installBase}: ${marker} was not found, so it does not look like a QueryGrid installation.`);
  }
}

module.exports = {
  parseUnsafeWriters,
  findUnsafeWriters,
  secureDirectory,
  assertQueryGridInstallBase,
  isDriveRoot,
};
