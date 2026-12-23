'use strict';

const path = require('node:path');
const { defineConfig } = require('@playwright/test');
const { defineBddConfig } = require('playwright-bdd');
const { SUITE_ROOT, STEPS_ROOT, TAGS_FILE, selectFeatures, toGlobPath } = require('./scripts/featureSelection');
const { prepareFeatureSources } = require('./scripts/featureSource');

// 1. Automation/automation-features/feature.properties names the products to run (@<product> tags).
// 2. Each selected product's <product>-feature.properties lists its automated .feature files.
// 3. One Playwright project per product with at least one listed feature is generated from them.
const selection = selectFeatures();
const runnable = selection.filter((s) => s.files.length > 0);

// The config is loaded by bddgen, the runner and every worker; report skipped products only once.
const quiet = process.env.QG_SELECTION_REPORTED === '1' || process.env.TEST_WORKER_INDEX !== undefined;
for (const s of quiet ? [] : selection.filter((x) => x.files.length === 0)) {
  console.warn(`[ProductTestSuite] @${s.product.id}: no features listed in ${path.relative(SUITE_ROOT, s.listFile)}; skipped.`);
}
if (runnable.length === 0) {
  throw new Error(
    `[ProductTestSuite] Nothing to run. Add @<product> tags to ${path.relative(SUITE_ROOT, TAGS_FILE)} ` +
      'and list feature files in the matching <product>-feature.properties.',
  );
}

// Listed features are mirrored into .features-src/<product> with the house header
// ("@author: Name" / "Feature : Name") normalised to strict Gherkin (see scripts/featureSource.js).
// Workers only load the config, so the mirror is written by bddgen and the runner, not per worker.
const isWorker = process.env.TEST_WORKER_INDEX !== undefined;
const projects = runnable.map(({ product, featureDir, files }) => {
  const sourceDir = path.join(SUITE_ROOT, '.features-src', product.id);
  const sources = isWorker
    ? files.map((f) => path.join(sourceDir, path.relative(featureDir, f)))
    : prepareFeatureSources(featureDir, files, sourceDir);
  return {
    name: product.id,
    testDir: defineBddConfig({
      outputDir: path.join(SUITE_ROOT, '.features-gen', product.id),
      featuresRoot: sourceDir,
      features: sources.map(toGlobPath),
      steps: [
        toGlobPath(path.join(STEPS_ROOT, product.id, '**', '*.js')),
        toGlobPath(path.join(__dirname, 'scripts', 'fixtures.js')),
        toGlobPath(path.join(__dirname, 'scripts', 'commonSteps.js')),
      ],
    }),
    use: { product: product.id },
  };
});

// Desktop-only suite: every project launches an installed QueryGrid .exe through the
// Electron driver. No browser projects are defined and no browsers need to be installed.
module.exports = defineConfig({
  timeout: 120_000,
  expect: { timeout: 10_000 },
  // The applications share machine state (install folder, ProgramData, ports), so run one at a time.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  outputDir: path.join(SUITE_ROOT, 'test-results'),
  reporter: [['list'], ['html', { outputFolder: path.join(SUITE_ROOT, 'playwright-report'), open: 'never' }]],
  projects,
});
