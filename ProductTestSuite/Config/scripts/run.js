'use strict';

// Runs the suite: generates Playwright tests from the selected .feature files (bddgen), then runs them.
// Usage: node Config/scripts/run.js [--tags=@qgls,@admin-server] [any playwright test options]
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { SUITE_ROOT, selectFeatures } = require('./featureSelection');

const CONFIG = path.join(SUITE_ROOT, 'Config', 'playwright.config.js');
const BDDGEN = path.join(SUITE_ROOT, 'node_modules', 'playwright-bdd', 'dist', 'cli', 'index.js');
const PLAYWRIGHT = path.join(SUITE_ROOT, 'node_modules', '@playwright', 'test', 'cli.js');

const env = { ...process.env };
const passThrough = [];
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--tags=')) env.QG_FEATURE_TAGS = args[i].slice('--tags='.length);
  else if (args[i] === '--tags') env.QG_FEATURE_TAGS = args[++i] || '';
  else passThrough.push(args[i]);
}

function run(script, scriptArgs) {
  const result = spawnSync(process.execPath, [script, ...scriptArgs], { cwd: SUITE_ROOT, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  return result.status == null ? 1 : result.status;
}

// Validate the tag and feature lists up front so problems are reported without a stack trace.
if (env.QG_FEATURE_TAGS != null) process.env.QG_FEATURE_TAGS = env.QG_FEATURE_TAGS;
try {
  const selection = selectFeatures();
  const listed = selection.filter((s) => s.files.length > 0);
  if (listed.length === 0) {
    console.error('[ProductTestSuite] Nothing to run: no feature files are listed for the selected tags ' +
      `(${selection.map((s) => `@${s.product.id}`).join(', ') || 'none'}).`);
    process.exit(1);
  }
  for (const s of listed) console.log(`[ProductTestSuite] @${s.product.id}: ${s.files.length} feature file(s)`);
  for (const s of selection.filter((x) => x.files.length === 0)) {
    console.log(`[ProductTestSuite] @${s.product.id}: no features listed in ${path.relative(SUITE_ROOT, s.listFile)}; skipped.`);
  }
  env.QG_SELECTION_REPORTED = '1';
} catch (err) {
  console.error(`[ProductTestSuite] ${err.message}`);
  process.exit(1);
}

let status = run(BDDGEN, ['--config', CONFIG]);
if (status === 0) status = run(PLAYWRIGHT, ['test', '--config', CONFIG, ...passThrough]);
process.exit(status);
