'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Feature files use the house header
//     @author: SakthiBala
//     Feature : <name>
// which strict Gherkin rejects (a tag can't contain spaces and keywords must be followed directly
// by ':'). The listed files are copied line-for-line into a generated folder with those lines
// normalised, so line numbers in reports still match the original files.
const KEYWORD = /^(\s*)(Feature|Rule|Background|Scenario Outline|Scenario Template|Scenario|Example|Examples)\s+:/;

function normaliseLine(line) {
  const author = line.match(/^(\s*)@author\s*:\s*(.+?)\s*$/i);
  if (author) return `${author[1]}@author:${author[2].replace(/\s+/g, '_')}`;
  return line.replace(KEYWORD, '$1$2:');
}

function normaliseFeature(text) {
  return text.replace(/^\uFEFF/, '').split(/\r?\n/).map(normaliseLine).join('\n');
}

// Mirrors `files` (absolute paths under sourceDir) into targetDir and returns the mirrored paths.
function prepareFeatureSources(sourceDir, files, targetDir) {
  fs.rmSync(targetDir, { recursive: true, force: true });
  return files.map((file) => {
    const target = path.join(targetDir, path.relative(sourceDir, file));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, normaliseFeature(fs.readFileSync(file, 'utf8')), 'utf8');
    return target;
  });
}

module.exports = { normaliseFeature, prepareFeatureSources };
