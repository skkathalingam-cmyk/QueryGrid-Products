'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_FILE = path.resolve(__dirname, '..', 'apps.properties');

// Values are taken literally (no Java-style backslash escapes) so Windows paths can be pasted as-is.
// With `lineContinuation`, a trailing backslash joins the next line (used for long lists, not paths).
function parseProperties(text, { lineContinuation = false } = {}) {
  const result = {};
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim();
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;
    while (lineContinuation && line.endsWith('\\') && i + 1 < lines.length) {
      line = `${line.slice(0, -1).trim()} ${lines[++i].trim()}`;
    }
    if (lineContinuation && line.endsWith('\\')) line = line.slice(0, -1).trim();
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

// Splits a comma/semicolon/whitespace separated list, dropping empty entries.
function parseList(value) {
  return (value || '').split(/[,;\s]+/).map((v) => v.trim()).filter(Boolean);
}

module.exports = { parseProperties, loadProperties, parseList, DEFAULT_FILE };
