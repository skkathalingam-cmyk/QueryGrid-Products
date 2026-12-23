'use strict';

const fs = require('node:fs');
const { expect, Given, When, Then } = require('../../../Config/scripts/fixtures');
const { hasExited, waitForExit } = require('../../../Config/scripts/appLauncher');
const { InstallerScreen } = require('../../automation-pageobjects/installer/InstallerScreen');
const { ExitSetupDialog } = require('../../automation-pageobjects/installer/ExitSetupDialog');
const { SplashScreenPage } = require('../../automation-pageobjects/installer/SplashScreenPage');
const { LicenseAgreementPage } = require('../../automation-pageobjects/installer/LicenseAgreementPage');
const { ChooseServicesPage } = require('../../automation-pageobjects/installer/ChooseServicesPage');
const { InstallWizardPage } = require('../../automation-pageobjects/installer/InstallWizardPage');
const { ConfigurePage } = require('../../automation-pageobjects/installer/ConfigurePage');
const { sandbox, resolveText, withMysql } = require('./installerHooks');

const ACCEPT_LICENSE = 'I accept the terms of the license agreement.';
const DISAGREE_LICENSE = 'I disagree the terms of the license agreement.';
// Loading screen before Configure/Uninstall runs for about 25 seconds.
const LOADING_TIMEOUT = 60000;
// Adding a docbase has about 23 seconds of built-in pauses; removal/licensing are shorter.
const PROGRESS_TIMEOUT = 120000;

const pages = (window) => ({
  screen: new InstallerScreen(window),
  dialog: new ExitSetupDialog(window),
  splash: new SplashScreenPage(window),
  license: new LicenseAgreementPage(window),
  services: new ChooseServicesPage(window),
  wizard: new InstallWizardPage(window),
  configure: new ConfigurePage(window),
});

async function waitForScreen(window, title, timeout = 30000) {
  await expect(new InstallerScreen(window).heading).toHaveText(title, { timeout });
}

// ---------------------------------------------------------------- navigation (composite) steps

When('the splash screen completes', async ({ window }) => {
  await pages(window).splash.waitUntilFinished();
});

Given('I have accepted the license agreement', async ({ window }) => {
  const { splash, license } = pages(window);
  await splash.waitUntilFinished();
  await waitForScreen(window, 'License Agreement');
  await license.accept();
  await waitForScreen(window, 'Choose the Services');
});

Given('the Choose the Services screen is displayed', async ({ window }) => {
  await pages(window).splash.waitUntilFinished();
  await waitForScreen(window, 'Choose the Services');
});

Given('I have opened the Install wizard', async ({ window }) => {
  const { splash, license, screen } = pages(window);
  await splash.waitUntilFinished();
  await waitForScreen(window, 'License Agreement');
  await license.accept();
  await waitForScreen(window, 'Choose the Services');
  await screen.click('Next');
  await waitForScreen(window, 'Install QueryGrid Server');
});

Given('I have reached the Java Location step with server directory {string}', async ({ window }, folder) => {
  const { screen } = pages(window);
  await screen.field('Server Directory').fill(resolveText(folder));
  await screen.click('Next');
  await waitForScreen(window, 'Java Location');
});

Given('I have reached the Database Server Connection step with JDK {string}', async ({ window }, jdk) => {
  const { screen } = pages(window);
  await screen.field('JDK location').fill(resolveText(jdk));
  await screen.click('Next');
  await waitForScreen(window, 'Database Server Connection');
});

Given('I have opened the {string} service', async ({ window }, service) => {
  const { splash, services, screen } = pages(window);
  await splash.waitUntilFinished();
  await waitForScreen(window, 'Choose the Services');
  await services.choose(service);
  await screen.click('Next');
});

When('the server configuration has been fetched', async ({ window }) => {
  await waitForScreen(window, 'Server Configuration Information', LOADING_TIMEOUT);
});

When('the uninstaller has fetched the server configuration', async ({ window }) => {
  await waitForScreen(window, 'Database Server Connection', LOADING_TIMEOUT);
});

Given('I have connected to the configured database server as {string} with password {string}', async ({ window }, user, password) => {
  const { screen, wizard } = pages(window);
  await waitForScreen(window, 'Server Configuration Information', LOADING_TIMEOUT);
  await screen.click('Continue');
  await waitForScreen(window, 'Database Server Connection');
  await screen.field('Superuser name').fill(resolveText(user));
  await screen.field('Superuser password').fill(resolveText(password));
  await wizard.testConnection();
  await expect(wizard.connectionStatus).toHaveText('Successfully connected to the database server.');
  await screen.click('Next');
  await waitForScreen(window, 'Configure QueryGrid Server');
});

Given('I have added the docbase {string} on server port {string} as {string} with password {string}', async ({ window }, name, port, user, password) => {
  const { screen, configure, wizard } = pages(window);
  await configure.option('Add a docbase to the repository.').check();
  await screen.click('Next');
  await waitForScreen(window, 'Add Docbase');
  await screen.field('Docbase name').fill(resolveText(name));
  await screen.field('Superuser name').fill(resolveText(user));
  await screen.field('Superuser password').fill(resolveText(password));
  await screen.field('Server port').fill(resolveText(port));
  await screen.click('Configure');
  await wizard.waitForProgressEnd(PROGRESS_TIMEOUT);
  await expect(wizard.progressPercent).toHaveText('100%');
  await screen.click('Next');
  await waitForScreen(window, 'Configure QueryGrid Server');
});

// ---------------------------------------------------------------- generic UI steps

When('I click the {string} button', async ({ window }, name) => {
  await pages(window).screen.click(name);
});

When('I enter {string} in the {string} field', async ({ window }, value, label) => {
  await pages(window).screen.field(label).fill(resolveText(value));
});

When('I clear the {string} field', async ({ window }, label) => {
  await pages(window).screen.field(label).fill('');
});

When('I select the {string} option', async ({ window }, label) => {
  await window.getByRole('radio', { name: label, exact: true }).check();
});

When('I select the docbase {string}', async ({ window }, name) => {
  await pages(window).configure.docbaseRadio(resolveText(name)).check();
});

When('I select the {string} checkbox', async ({ window }, label) => {
  await window.getByRole('checkbox', { name: label }).check();
});

When('I test the database connection', async ({ window }) => {
  await pages(window).wizard.testConnection();
});

When('I choose the folder {string} in the Browse dialog', async ({ window, electronApp }, folder) => {
  await InstallWizardPage.stubFolderDialog(electronApp, resolveText(folder));
  await pages(window).screen.click('Browse');
});

Then('the screen title should be {string}', async ({ window }, title) => {
  await waitForScreen(window, title);
});

Then('the screen intro should be {string}', async ({ window }, text) => {
  await expect(pages(window).screen.intro.first()).toHaveText(text);
});

Then('I should see the text {string}', async ({ window }, text) => {
  await expect(window.getByText(resolveText(text), { exact: true }).first()).toBeVisible();
});

Then('I should not see the text {string}', async ({ window }, text) => {
  await expect(window.getByText(resolveText(text), { exact: true })).toHaveCount(0);
});

Then('the {string} button should be enabled', async ({ window }, name) => {
  await expect(pages(window).screen.button(name)).toBeEnabled();
});

Then('the {string} button should be disabled', async ({ window }, name) => {
  await expect(pages(window).screen.button(name)).toBeDisabled();
});

Then('the {string} button should not be displayed', async ({ window }, name) => {
  await expect(pages(window).screen.button(name)).toHaveCount(0);
});

Then('the {string} field should contain {string}', async ({ window }, label, value) => {
  await expect(pages(window).screen.field(label)).toHaveValue(resolveText(value));
});

Then('the {string} field should be read-only', async ({ window }, label) => {
  await expect(pages(window).screen.field(label)).toHaveAttribute('readonly', '');
});

Then('the {string} field should be editable', async ({ window }, label) => {
  await expect(pages(window).screen.field(label)).toBeEditable();
});

Then('the {string} field placeholder should be {string}', async ({ window }, label, placeholder) => {
  await expect(pages(window).screen.field(label)).toHaveAttribute('placeholder', placeholder);
});

Then('the {string} option should be selected', async ({ window }, label) => {
  await expect(window.getByRole('radio', { name: label, exact: true })).toBeChecked();
});

Then('the {string} option should not be selected', async ({ window }, label) => {
  await expect(window.getByRole('radio', { name: label, exact: true })).not.toBeChecked();
});

Then('the {string} option should be disabled', async ({ window }, label) => {
  await expect(window.getByRole('radio', { name: label, exact: true })).toBeDisabled();
});

Then('the {string} option should be enabled', async ({ window }, label) => {
  await expect(window.getByRole('radio', { name: label, exact: true })).toBeEnabled();
});

Then('the {string} checkbox should not be checked', async ({ window }, label) => {
  await expect(window.getByRole('checkbox', { name: label })).not.toBeChecked();
});

Then('the connection status should be {string}', async ({ window }, text) => {
  await expect(pages(window).wizard.connectionStatus).toHaveText(resolveText(text));
});

Then('the connection status should start with {string}', async ({ window }, text) => {
  await expect(pages(window).wizard.connectionStatus).toHaveText(new RegExp(`^${escapeRegExp(resolveText(text))}`));
});

Then('the connection status should be shown as an error', async ({ window }) => {
  await expect(pages(window).wizard.connectionStatus).toHaveClass(/connection-status-error/);
});

Then('the connection status should not be displayed', async ({ window }) => {
  await expect(pages(window).wizard.connectionStatus).toHaveCount(0);
});

Then('the warning {string} should be displayed', async ({ window }, text) => {
  await expect(window.locator('.content-body p.connection-status-error', { hasText: text })).toBeVisible();
});

Then('the validation error should be {string}', async ({ window }, text) => {
  await expect(pages(window).configure.validationError).toHaveText(resolveText(text));
});

// ---------------------------------------------------------------- splash / branding

Then('the splash screen should show the title {string} and version {string}', async ({ window }, title, version) => {
  const { splash } = pages(window);
  await expect(splash.title).toHaveText(title);
  await expect(splash.version).toHaveText(version);
  await expect(splash.logo).toBeVisible();
});

Then('the splash progress bar should advance', async ({ window }) => {
  const { splash } = pages(window);
  await expect(splash.progressTrack).toBeVisible();
  const first = await splash.progressPercent();
  await expect.poll(() => splash.progressPercent(), { timeout: 5000 }).toBeGreaterThan(first);
});

Then('the loading screen should show the title {string} and the text {string}', async ({ window }, title, text) => {
  const { splash } = pages(window);
  await expect(splash.title).toHaveText(title);
  await expect(splash.loadingText).toHaveText(text);
});

Then('the sidebar should show {string}, {string} and {string}', async ({ window }, title, subtitle, version) => {
  const { screen } = pages(window);
  await expect(screen.sidebarTitle).toHaveText(title);
  await expect(screen.sidebarSubtitle).toHaveText(subtitle);
  await expect(screen.sidebarVersion).toHaveText(version);
});

Then('the window title should be {string}', async ({ window }, title) => {
  await expect(window).toHaveTitle(title);
});

Then('the application window should be {int} by {int} and not resizable', async ({ electronApp }, width, height) => {
  const info = await electronApp.evaluate(({ BrowserWindow }) => {
    const [win] = BrowserWindow.getAllWindows();
    const [w, h] = win.getSize();
    return { w, h, resizable: win.isResizable() };
  });
  // Display scaling can round the outer size by a pixel.
  expect(Math.abs(info.w - width)).toBeLessThanOrEqual(2);
  expect(Math.abs(info.h - height)).toBeLessThanOrEqual(2);
  expect(info.resizable).toBe(false);
});

Then('the application window should not have a menu bar', async ({ electronApp }) => {
  const hasMenu = await electronApp.evaluate(({ BrowserWindow, Menu }) => {
    const [win] = BrowserWindow.getAllWindows();
    return Boolean(win.isMenuBarVisible() && Menu.getApplicationMenu());
  });
  expect(hasMenu).toBe(false);
});

// ---------------------------------------------------------------- license

Then('the license agreement should show the {string} license text', async ({ window }, product) => {
  const { license } = pages(window);
  await expect(license.licenseTitle).toHaveText(product);
  await expect(license.licenseText).not.toBeEmpty();
});

Then('neither license option should be selected', async ({ window }) => {
  const { license } = pages(window);
  await expect(license.option(ACCEPT_LICENSE)).not.toBeChecked();
  await expect(license.option(DISAGREE_LICENSE)).not.toBeChecked();
});

// ---------------------------------------------------------------- choose the services

Then('the available services should be {string}', async ({ window }, list) => {
  const expected = list.split(',').map((s) => s.trim());
  await expect(pages(window).services.serviceTitles).toHaveText(expected);
});

Then('the {string} service should be selected', async ({ window }, service) => {
  await expect(pages(window).services.radio(service)).toBeChecked();
});

Then('the {string} service should be described as {string}', async ({ window }, service, text) => {
  await expect(pages(window).services.description(service)).toHaveText(text);
});

When('I choose the {string} service', async ({ window }, service) => {
  await pages(window).services.choose(service);
});

// ---------------------------------------------------------------- install wizard

Then('the components to be installed should be listed', async ({ window }) => {
  const { wizard } = pages(window);
  await expect(wizard.componentList.first()).toBeVisible();
  expect(await wizard.componentList.count()).toBeGreaterThan(0);
});

Then('the field hint should be {string}', async ({ window }, text) => {
  await expect(pages(window).wizard.fieldHint).toHaveText(text);
});

// ---------------------------------------------------------------- progress (install / configure / uninstall)

When('I wait for the operation to finish', async ({ window }) => {
  await pages(window).wizard.waitForProgressEnd(PROGRESS_TIMEOUT);
});

Then('the progress should show {string}', async ({ window }, text) => {
  await expect(pages(window).wizard.progressPercent).toHaveText(text);
});

Then('the progress should be marked as failed', async ({ window }) => {
  await expect(pages(window).wizard.progressPercent).toHaveText(/% - Failed$/);
});

Then('the progress error should start with {string}', async ({ window }, text) => {
  await expect(pages(window).wizard.progressError).toHaveText(new RegExp(`^${escapeRegExp(resolveText(text))}`));
});

Then('the progress log should contain {string}', async ({ window }, text) => {
  await expect(pages(window).wizard.progressLog.getByText(resolveText(text), { exact: true }).first()).toBeVisible();
});

Then('the system administrator credentials should be displayed', async ({ window }) => {
  const { configure } = pages(window);
  await expect(configure.credentials).toBeVisible();
  await expect(configure.credentialCodes.first()).toHaveText('admin');
  await expect(configure.credentialCodes.nth(1)).not.toBeEmpty();
});

Given('the Installer package does not contain the Admin Server checksum manifest', async ({ electronApp, $test }) => {
  const resourcesPath = await electronApp.evaluate(() => process.resourcesPath);
  const hasManifest = fs.existsSync(require('node:path').join(resourcesPath, 'adminserver-checksums.json'));
  $test.skip(hasManifest, 'This Installer build ships adminserver-checksums.json; the missing-manifest failure cannot be reproduced.');
});

// ---------------------------------------------------------------- configure / uninstall data

Then('the server details should include {string}', async ({ window }, text) => {
  await expect(pages(window).configure.serverDetails.getByText(resolveText(text), { exact: true })).toBeVisible();
});

Then('the configured docbases should be {string}', async ({ window }, list) => {
  const expected = list.split(',').map((s) => resolveText(s.trim()));
  await expect(pages(window).configure.configuredDocbaseItems).toHaveText(expected);
});

Then('the {string} configuration option should be unavailable', async ({ window }, label) => {
  const row = pages(window).configure.optionRow(label);
  await expect(row).toContainText(`${label} (No docbases available)`);
  await expect(row.locator('input[type="radio"]')).toBeDisabled();
});

Then('the {string} configuration option should be available', async ({ window }, label) => {
  const row = pages(window).configure.optionRow(label);
  await expect(row).not.toContainText('(No docbases available)');
  await expect(row.locator('input[type="radio"]')).toBeEnabled();
});

When('I choose the {string} configuration option', async ({ window }, label) => {
  await pages(window).configure.option(label).check();
});

Then('the {string} configuration option should be selected', async ({ window }, label) => {
  await expect(pages(window).configure.option(label)).toBeChecked();
});

Then('the docbase {string} should be offered', async ({ window }, name) => {
  await expect(pages(window).configure.docbaseRadio(resolveText(name))).toBeVisible();
});

Then('the sandbox server information should list docbase {string} on port {string}', async ({}, name, port) => {
  const info = JSON.parse(fs.readFileSync(sandbox.serverInfoFile(), 'utf8'));
  expect(info[resolveText(name)]?.port).toBe(Number(resolveText(port)));
});

Then('the sandbox server information should not list docbase {string}', async ({}, name) => {
  const info = JSON.parse(fs.readFileSync(sandbox.serverInfoFile(), 'utf8'));
  expect(info[resolveText(name)]).toBeUndefined();
});

Then('the sandbox server information should mark docbase {string} as licensing on port {string}', async ({}, name, port) => {
  const info = JSON.parse(fs.readFileSync(sandbox.serverInfoFile(), 'utf8'));
  const entry = info[resolveText(name)] || {};
  expect(Number(entry.LSPort)).toBe(Number(resolveText(port)));
});

Then('the database server should have the database {string}', async ({}, name) => {
  const rows = await withMysql((c) => c.query('SELECT 1 FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?', [resolveText(name)]).then(([r]) => r));
  expect(rows).toHaveLength(1);
});

Then('the database server should not have the database {string}', async ({}, name) => {
  const rows = await withMysql((c) => c.query('SELECT 1 FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?', [resolveText(name)]).then(([r]) => r));
  expect(rows).toHaveLength(0);
});

Then('the QueryGrid Server folder should have been removed from the sandbox', async () => {
  expect(fs.existsSync(sandbox.installBase())).toBe(false);
});

// ---------------------------------------------------------------- exit popup

When('I request to close the application window', async ({ electronApp }) => {
  await ExitSetupDialog.requestWindowClose(electronApp);
});

Then('the Exit Setup confirmation should be displayed', async ({ window }) => {
  const { dialog } = pages(window);
  await expect(dialog.title).toHaveText('Exit Setup?');
  await expect(dialog.message).toHaveText('Setup is not complete. If you exit now, the program will not be installed. Are you sure you want to cancel?');
  await expect(dialog.noButton).toBeVisible();
  await expect(dialog.yesButton).toBeVisible();
});

Then('the Exit Setup confirmation should not be displayed', async ({ window }) => {
  await expect(pages(window).dialog.dialog).toHaveCount(0);
});

When('I answer {string} to the Exit Setup confirmation', async ({ window }, answer) => {
  const { dialog } = pages(window);
  if (answer === 'Yes') await dialog.answerYes();
  else await dialog.answerNo();
});

When('I click the {string} button to leave the Installer', async ({ window }, name) => {
  await pages(window).screen.button(name).click({ noWaitAfter: true }).catch((error) => {
    if (!/closed|Target|destroyed/i.test(error.message)) throw error;
  });
});

Then('the application should exit', async ({ electronApp }) => {
  expect(hasExited(electronApp) || (await waitForExit(electronApp, 15000))).toBe(true);
});

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
