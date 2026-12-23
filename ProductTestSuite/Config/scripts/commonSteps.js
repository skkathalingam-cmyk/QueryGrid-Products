'use strict';

const { expect, Given, Then } = require('./fixtures');
const { closeApp, hasExited, waitForExit } = require('./appLauncher');

// Products register how their window close is confirmed (e.g. the Installer's "Exit Setup?"
// popup). A handler receives { electronApp, window } and must leave the app on its way out.
const closeHandlers = new Map();

function registerCloseHandler(productId, handler) {
  closeHandlers.set(productId, handler);
}

// First step of every scenario: starts the configured .exe and waits for its first window.
Given('Launch Application', async ({ window }) => {
  await expect(window.locator('body')).toBeVisible();
});

// Last step of every scenario: closes the application through its own close path (including any
// in-app confirmation popup) and checks that the process really exits. Passes when a previous
// step (Finish / Close / Yes) has already closed it.
Then('Close Application', async ({ electronApp, product, launchConfig }) => {
  if (hasExited(electronApp)) return;
  const handler = closeHandlers.get(product);
  if (handler) {
    const window = electronApp.windows().find((w) => !w.isClosed());
    if (window) await handler({ electronApp, window });
  } else {
    await closeApp(electronApp, launchConfig.closeTimeout);
  }
  expect(await waitForExit(electronApp, launchConfig.closeTimeout), `${product} did not exit after Close Application`).toBe(true);
});

module.exports = { registerCloseHandler };
