'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { parseProperties } = require('./properties');

const DEFAULT_FILE = path.resolve(__dirname, '..', 'testdata.properties');
const LOCAL_FILE = path.resolve(__dirname, '..', 'testdata.local.properties');

function expandEnv(value) {
  return value.replace(/%([^%]+)%/g, (match, name) => {
    const hit = Object.keys(process.env).find((k) => k.toLowerCase() === name.toLowerCase());
    return hit ? process.env[hit] : match;
  });
}

function readFile(file) {
  return fs.existsSync(file) ? parseProperties(fs.readFileSync(file, 'utf8')) : {};
}

let cache;

// Config/testdata.properties, overlaid by Config/testdata.local.properties (or QG_TESTDATA_PROPERTIES).
function loadTestData() {
  if (cache) return cache;
  const overlay = process.env.QG_TESTDATA_PROPERTIES || LOCAL_FILE;
  if (process.env.QG_TESTDATA_PROPERTIES && !fs.existsSync(overlay)) {
    throw new Error(`QG_TESTDATA_PROPERTIES points to a missing file: ${overlay}`);
  }
  const merged = { ...readFile(DEFAULT_FILE), ...readFile(overlay) };
  for (const key of Object.keys(merged)) merged[key] = expandEnv(merged[key]);
  cache = merged;
  return cache;
}

function get(key, fallback = '') {
  const value = loadTestData()[key];
  return value === undefined || value === '' ? fallback : value;
}

function require_(key) {
  const value = get(key);
  if (!value) throw new Error(`Test data "${key}" is not set (Config/testdata.properties or testdata.local.properties).`);
  return value;
}

// Replaces ${key} tokens in step parameters with test data values.
function resolve(text) {
  return String(text).replace(/\$\{([^}]+)\}/g, (match, key) => require_(key.trim()));
}

function mysqlConfig() {
  return {
    host: get('mysql.host', '127.0.0.1'),
    port: Number(get('mysql.port', '3306')),
    user: get('mysql.user'),
    password: get('mysql.password'),
  };
}

const isMysqlConfigured = () => Boolean(get('mysql.user'));

module.exports = { loadTestData, get, require: require_, resolve, mysqlConfig, isMysqlConfigured };
