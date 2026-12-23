'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { PRODUCTS } = require('./products');
const { parseProperties, parseList } = require('./properties');

const SUITE_ROOT = path.resolve(__dirname, '..', '..');
const AUTOMATION_ROOT = path.join(SUITE_ROOT, 'Automation');
const FEATURES_ROOT = path.join(AUTOMATION_ROOT, 'automation-features');
const STEPS_ROOT = path.join(AUTOMATION_ROOT, 'automation-steps');
const PAGEOBJECTS_ROOT = path.join(AUTOMATION_ROOT, 'automation-pageobjects');
const TAGS_FILE = path.join(FEATURES_ROOT, 'feature.properties');

function readProperties(file) {
  if (!fs.existsSync(file)) throw new Error(`Properties file not found: ${file}`);
  return parseProperties(fs.readFileSync(file, 'utf8'), { lineContinuation: true });
}

// Tags come from feature.properties (`tags=@installer,@qgls`). QG_FEATURE_TAGS overrides the file
// for a single run (npm test -- --tags=@qgls sets it).
function readIncludedTags() {
  const raw = process.env.QG_FEATURE_TAGS != null ? process.env.QG_FEATURE_TAGS : readProperties(TAGS_FILE).tags;
  const products = [];
  for (const tag of parseList(raw)) {
    if (!tag.startsWith('@')) throw new Error(`Tag "${tag}" must start with @ (for example @${PRODUCTS[0].id}).`);
    const product = PRODUCTS.find((p) => p.id.toLowerCase() === tag.slice(1).toLowerCase());
    if (!product) {
      throw new Error(`Unknown tag "${tag}". Expected one of: ${PRODUCTS.map((p) => `@${p.id}`).join(', ')}`);
    }
    if (!products.includes(product)) products.push(product);
  }
  return PRODUCTS.filter((p) => products.includes(p));
}

// <product>/<product>-feature.properties lists the feature files (`features=a.feature, b.feature`)
// that are automated for that product, relative to the product's feature folder.
function readProductFeatures(product) {
  const featureDir = path.join(FEATURES_ROOT, product.id);
  const listFile = path.join(featureDir, `${product.id}-feature.properties`);
  const files = [];
  for (const entry of parseList(readProperties(listFile).features)) {
    const name = path.extname(entry) ? entry : `${entry}.feature`;
    const file = path.resolve(featureDir, name);
    if (path.extname(file).toLowerCase() !== '.feature') throw new Error(`${listFile}: "${entry}" is not a .feature file.`);
    if (path.relative(featureDir, file).startsWith('..')) throw new Error(`${listFile}: "${entry}" is outside ${featureDir}.`);
    if (!fs.existsSync(file)) throw new Error(`${listFile}: feature file not found: ${file}`);
    if (!files.includes(file)) files.push(file);
  }
  return { product, featureDir, listFile, files };
}

// Products selected by tag, each with its listed feature files. Products whose list is empty are
// returned with `files: []` so callers can report them.
function selectFeatures() {
  return readIncludedTags().map(readProductFeatures);
}

const toGlobPath = (p) => p.split(path.sep).join('/');

module.exports = {
  SUITE_ROOT,
  AUTOMATION_ROOT,
  FEATURES_ROOT,
  STEPS_ROOT,
  PAGEOBJECTS_ROOT,
  TAGS_FILE,
  readIncludedTags,
  readProductFeatures,
  selectFeatures,
  toGlobPath,
};
