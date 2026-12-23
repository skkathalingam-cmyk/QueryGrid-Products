'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { _electron: electron } = require('@playwright/test');
const { loadProperties } = require('./properties');
const { resolveShortcut, splitArgs } = require('./shortcut');
const { getProduct } = require('./products');

// Builds the launch settings for a product from Config/apps.properties.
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

// Windows environment names are case-insensitive: an override must replace the inherited variable
// whatever its casing (e.g. "ProgramData" vs "PROGRAMDATA"), otherwise both are passed and one is lost.
function mergeEnv(base, overrides) {
  const merged = { ...base };
  for (const [name, value] of Object.entries(overrides)) {
    if (process.platform === 'win32') {
      for (const key of Object.keys(merged)) if (key.toLowerCase() === name.toLowerCase()) delete merged[key];
    }
    merged[name] = value;
  }
  return merged;
}

// Starts the installed desktop application and drives it through Playwright's Electron
// driver (Chrome DevTools Protocol) - no browser is downloaded or launched.
// `env` holds per-scenario environment overrides (e.g. a sandboxed ProgramData).
async function launchApp(config, env = {}) {
  const app = await electron.launch({
    executablePath: config.executablePath,
    args: config.args,
    cwd: config.cwd,
    timeout: config.timeout,
    env: mergeEnv(process.env, env),
  });
  // ElectronApplication.process() is unavailable once the app has exited, so keep the handle.
  processes.set(app, app.process());
  return app;
}

const processes = new WeakMap();
const processOf = (app) => processes.get(app) || app.process();

// Resolves true when the application process has exited within `ms`.
function waitForExit(app, ms) {
  const proc = processOf(app);
  if (proc.exitCode !== null || proc.signalCode !== null) return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), ms);
    proc.once('exit', () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

const hasExited = (app) => {
  const proc = processOf(app);
  return proc.exitCode !== null || proc.signalCode !== null;
};

// Apps may block a normal close (e.g. the Admin Server's "close?" prompt), so a graceful close
// is time-limited, then the app is told to exit without close handlers, then the process is killed.
async function closeApp(app, closeTimeout = 10000) {
  const proc = processOf(app);
  const exited = new Promise((resolve) => {
    if (proc.exitCode !== null || proc.signalCode !== null) resolve();
    else proc.once('exit', resolve);
  });
  const within = (ms) => Promise.race([exited.then(() => true), new Promise((r) => setTimeout(() => r(false), ms))]);

  app.close().catch(() => {});
  if (await within(closeTimeout)) return;
  app.evaluate(({ app: electronApp }) => electronApp.exit(0)).catch(() => {});
  if (await within(5000)) return;
  // On Windows the driver starts the .exe through cmd.exe; kill the whole tree, not just the wrapper.
  if (process.platform === 'win32' && proc.pid) {
    spawnSync('taskkill.exe', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
  } else {
    proc.kill();
  }
  await within(5000);
}

module.exports = { getLaunchConfig, launchApp, closeApp, waitForExit, hasExited };
