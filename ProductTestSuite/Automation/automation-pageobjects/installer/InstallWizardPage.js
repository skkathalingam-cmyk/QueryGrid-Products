'use strict';

const { InstallerScreen } = require('./InstallerScreen');

// Install wizard: directory -> Java location -> database server connection -> installation progress.
// Also reused for the shared database-connection and progress panels of Configure and Uninstall.
class InstallWizardPage extends InstallerScreen {
  constructor(page) {
    super(page);
    this.componentList = page.locator('.setup-summary .component-list li');
    this.fieldHint = page.locator('.field-hint');
    this.testConnectionButton = page.locator('.connection-test-actions button');
    this.connectionStatus = page.locator('.connection-test-actions ~ p.connection-status');
    this.progressTrack = page.locator('.installation-progress-track');
    this.progressFill = page.locator('.installation-progress-fill');
    this.progressPercent = page.locator('.installation-progress-percent');
    this.progressLog = page.locator('.installation-log');
    this.progressError = page.locator('.installation-progress-section > p.connection-status-error');
    this.warnings = page.locator('.content-body p.connection-status-error').filter({ hasText: /^Warning:/ });
  }

  // The Browse buttons open the native folder picker; tests replace it with a fixed answer.
  static async stubFolderDialog(electronApp, folder) {
    await electronApp.evaluate(({ dialog }, selected) => {
      dialog.showOpenDialog = async () => (selected ? { canceled: false, filePaths: [selected] } : { canceled: true, filePaths: [] });
    }, folder);
  }

  async testConnection() {
    await this.testConnectionButton.click();
    await this.page.waitForFunction(
      () => document.querySelector('.connection-test-actions button')?.textContent.trim() === 'Test Connection',
      null,
      { timeout: 30000 },
    );
  }

  // Waits until a progress run has stopped: 100% (success) or any "% - Failed" state.
  async waitForProgressEnd(timeout) {
    await this.page.waitForFunction(
      () => {
        const text = document.querySelector('.installation-progress-percent')?.textContent || '';
        return text === '100%' || text.endsWith('- Failed');
      },
      null,
      { timeout },
    );
  }
}

module.exports = { InstallWizardPage };
