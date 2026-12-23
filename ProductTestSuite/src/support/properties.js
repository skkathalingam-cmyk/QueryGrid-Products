'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_FILE = path.resolve(__dirname, '..', '..', 'config', 'apps.properties');

// Values are taken literally (no Java-style backslash escapes) so Windows paths can be pasted as-is.
function parseProperties(text) {
  const result = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;
    const sep = line.search(/[=:]/);
    if (sep <= 0) continue;
    const key = line.slice(0, sep).trim();
    let value = line.slice(sep + 1).trim();
    if (value.length >= 2 && /^(["']).*\1$/.test(value)) value = value.slice(1, -1);
    result[key] = value;
  }
  return result;
}

function expandEnv(value) {
  return value.replace(/%([^%]+)%/g, (match, name) => {
    const hit = Object.keys(process.env).find((k) => k.toLowerCase() === name.toLowerCase());
    return hit ? process.env[hit] : match;
  });
}

// QG_APPS_PROPERTIES may point at an alternative file (e.g. per machine or CI agent).
function loadProperties(file = process.env.QG_APPS_PROPERTIES || DEFAULT_FILE) {
  if (!fs.existsSync(file)) throw new Error(`Properties file not found: ${file}`);
  const props = parseProperties(fs.readFileSync(file, 'utf8'));
  for (const key of Object.keys(props)) props[key] = expandEnv(props[key]);
  return props;
}

module.exports = { parseProperties, loadProperties, DEFAULT_FILE };
