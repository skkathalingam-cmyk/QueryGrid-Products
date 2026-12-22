const assert = require('node:assert/strict');
const test = require('node:test');
const { buildServerDatabaseInfoJson, generateSystemPassword } = require('./docbaseBundle');

test('each docbase gets its own random system password instead of a shared default', () => {
  const passwords = new Set(Array.from({ length: 20 }, generateSystemPassword));
  assert.equal(passwords.size, 20);
  for (const password of passwords) {
    assert.match(password, /^[A-Za-z0-9_-]{24}$/);
    assert.notEqual(password, 'admin123');
  }

  const info = JSON.parse(buildServerDatabaseInfoJson({
    host: 'localhost', port: 3306, serverPort: 9000, docbaseName: 'doc1',
    docbaseSuperuserName: 'root', docbaseSuperuserPassword: 'pw', dbType: 'mysql',
    systemUsername: 'admin', systemUserpassword: 'generated-secret',
  }));
  assert.equal(info.systemUsername, 'admin');
  assert.equal(info.systemUserpassword, 'generated-secret');
});

test('docbase folder removal refuses names that could escape the install folder', async () => {
  const { removeDocbaseBundle } = require('./docbaseBundle');
  for (const name of ['..', '..\\..\\Windows', 'doc/../x', '', 'a;b']) {
    await assert.rejects(removeDocbaseBundle(name), /Invalid docbase name/);
  }
});
