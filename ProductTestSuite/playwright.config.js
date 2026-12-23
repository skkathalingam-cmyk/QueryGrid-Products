'use strict';

const { defineConfig } = require('@playwright/test');
const { PRODUCTS } = require('./src/support/products');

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
  outputDir: './test-results',
  reporter: [['list'], ['html', { outputFolder: './playwright-report', open: 'never' }]],
  projects: PRODUCTS.map((p) => ({
    name: p.id,
    testDir: `./tests/${p.id}`,
    use: { product: p.id },
  })),
});
