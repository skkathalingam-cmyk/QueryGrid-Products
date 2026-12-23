'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { _electron: electron } = require('@playwright/test');
const { loadProperties } = require('./properties');
const { resolveShortcut, splitArgs } = require('./shortcut');
const { getProduct } = require('./products');

// Builds the launch settings for a product from config/apps.properties.
// Returns null when the product has no path configured.
function getLaunchConfig(productId, props = loadProperties()) {
  const product = getProduct(productId);
  const configured = props[`${product.key}.path`];
  if (!configured) return null;
  if (!fs.existsSync(configured)) throw new Error(`${product.key}.path does not exist: ${configured}`);

  let executablePath = configured;
  let args = [];
  let cwd = '';
  if (path.extname(configured).toLowerCase() === '.lnk') {
    const lnk = resolveShortcut(configured);
    executablePath = lnk.target;
    args = splitArgs(lnk.args);
    cwd = lnk.cwd;
  }
  if (path.extname(executablePath).toLowerCase() !== '.exe') {
    throw new Error(`${product.key}.path must be an .exe or a shortcut to one: ${executablePath}`);
  }
  if (!fs.existsSync(executablePath)) throw new Error(`Executable not found: ${executablePath}`);

  return {
    product,
    executablePath,
    args: [...args, ...splitArgs(props[`${product.key}.args`])],
    cwd: props[`${product.key}.cwd`] || cwd || path.dirname(executablePath),
    timeout: Number(props['launch.timeoutMs']) || 60000,
    closeTimeout: Number(props['launch.closeTimeoutMs']) || 10000,
  };
}

// Starts the installed desktop application and drives it through Playwright's Electron
// driver (Chrome DevTools Protocol) - no browser is downloaded or launched.
async function launchApp(config) {
  return electron.launch({
    executablePath: config.executablePath,
    args: config.args,
    cwd: config.cwd,
    timeout: config.timeout,
  });
}

// Apps may block a normal close (e.g. the Admin Server's "close?" prompt), so a graceful close
// is time-limited, then the app is told to exit without close handlers, then the process is killed.
async function closeApp(app, closeTimeout = 10000) {
  const proc = app.process();
  const exited = new Promise((resolve) => {
    if (proc.exitCode !== null || proc.signalCode !== null) resolve();
    else proc.once('exit', resolve);
  });
  const within = (ms) => Promise.race([exited.then(() => true), new Promise((r) => setTimeout(() => r(false), ms))]);

  app.close().catch(() => {});
  if (await within(closeTimeout)) return;
  app.evaluate(({ app: electronApp }) => electronApp.exit(0)).catch(() => {});
  if (await within(5000)) return;
  proc.kill();
  await within(5000);
}

module.exports = { getLaunchConfig, launchApp, closeApp };
