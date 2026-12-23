'use strict';

const { expect } = require('@playwright/test');
const { test: base, createBdd } = require('playwright-bdd');
const { getLaunchConfig, launchApp, closeApp } = require('./appLauncher');

// Each Playwright project sets `product` (see Config/playwright.config.js). Every scenario gets a
// fresh application instance (`electronApp`) and its first window (`window`).
const test = base.extend({
  product: [null, { option: true }],

  launchConfig: async ({ product }, use) => {
    if (!product) throw new Error('No product set for this project in Config/playwright.config.js');
    const config = getLaunchConfig(product);
    test.skip(!config, `No application path configured for "${product}" in Config/apps.properties`);
    await use(config);
  },

  electronApp: async ({ launchConfig }, use) => {
    const app = await launchApp(launchConfig);
    try {
      await use(app);
    } finally {
      await closeApp(app, launchConfig.closeTimeout);
    }
  },

  window: async ({ electronApp, launchConfig }, use, testInfo) => {
    const win = await electronApp.firstWindow({ timeout: launchConfig.timeout });
    await win.waitForLoadState('domcontentloaded');
    await use(win);
    if (testInfo.status !== testInfo.expectedStatus && !win.isClosed()) {
      const screenshot = await win.screenshot().catch(() => null);
      if (screenshot) await testInfo.attach('failure-screenshot', { body: screenshot, contentType: 'image/png' });
    }
  },
});

// Step definitions in Automation/automation-steps/<product> import Given/When/Then from here.
const { Given, When, Then, Before, After } = createBdd(test);

module.exports = { test, expect, Given, When, Then, Before, After };
