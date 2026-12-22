const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { parseUnsafeWriters, findUnsafeWriters, secureDirectory, assertQueryGridInstallBase } = require('./fsSecurity');

test('flags broad groups that can write, ignoring read-only and inherit-only entries', () => {
  const legacyInstallBase = [
    'C:\\QueryGrid BUILTIN\\Administrators:(I)(OI)(CI)(F)',
    '             NT AUTHORITY\\SYSTEM:(I)(OI)(CI)(F)',
    '             BUILTIN\\Users:(I)(OI)(CI)(RX)',
    '             NT AUTHORITY\\Authenticated Users:(I)(M)',
    '             NT AUTHORITY\\Authenticated Users:(I)(OI)(CI)(IO)(M)',
    '',
    'Successfully processed 1 files; Failed processing 0 files',
  ].join('\r\n');
  assert.deepEqual(parseUnsafeWriters(legacyInstallBase, 'C:\\QueryGrid'), ['NT AUTHORITY\\Authenticated Users']);

  const programDataFolder = [
    'C:\\ProgramData\\QueryGrid NT AUTHORITY\\SYSTEM:(I)(OI)(CI)(F)',
    '                         BUILTIN\\Users:(I)(OI)(CI)(RX)',
    '                         BUILTIN\\Users:(I)(CI)(WD,AD,WEA,WA)',
  ].join('\r\n');
  assert.deepEqual(parseUnsafeWriters(programDataFolder, 'C:\\ProgramData\\QueryGrid'), ['BUILTIN\\Users']);

  assert.deepEqual(parseUnsafeWriters('C:\\x BUILTIN\\Users:(OI)(CI)(RX)\r\n          BUILTIN\\Administrators:(OI)(CI)(F)', 'C:\\x'), []);
});

test('secured folders and the files created in them are not writable by ordinary users', { skip: process.platform !== 'win32' }, async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'qg-acl-'));
  try {
    await secureDirectory(directory);
    await fs.writeFile(path.join(directory, 'startServer.bat'), '@echo off');
    assert.deepEqual(await findUnsafeWriters(directory), []);
    assert.deepEqual(await findUnsafeWriters(path.join(directory, 'startServer.bat')), []);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('uninstall only deletes folders that hold a QueryGrid installation', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'qg-guard-'));
  try {
    await assert.rejects(assertQueryGridInstallBase('C:\\', '27.1'), /dedicated QueryGrid installation folder/);
    await assert.rejects(assertQueryGridInstallBase('relative\\path', '27.1'), /dedicated QueryGrid installation folder/);
    await assert.rejects(assertQueryGridInstallBase(directory, '27.1'), /does not look like a QueryGrid installation/);
    const configDirectory = path.join(directory, 'product', '27.1', 'config');
    await fs.mkdir(configDirectory, { recursive: true });
    await fs.writeFile(path.join(configDirectory, 'querygrid_server.config.properties'), 'SERVER_VERSION = 27.1');
    await assertQueryGridInstallBase(directory, '27.1');
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
