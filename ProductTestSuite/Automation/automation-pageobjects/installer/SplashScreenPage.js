'use strict';

// Start-up splash (about 5 seconds) and the configure/uninstall "Fetching Database Server
// Configurations..." loading screen (about 25 seconds); both use the splash layout.
class SplashScreenPage {
  constructor(page) {
    this.page = page;
    this.container = page.locator('.splash-container');
    this.logo = this.container.locator('.splash-logo img');
    this.title = this.container.locator('.splash-title');
    this.version = this.container.locator('.splash-version');
    this.progressTrack = this.container.locator('.splash-progress-track');
    this.progressFill = this.container.locator('.splash-progress-fill');
    this.loadingText = this.container.locator('.splash-loading-text');
  }

  async progressPercent() {
    const style = (await this.progressFill.getAttribute('style')) || '';
    const match = style.match(/width:\s*([\d.]+)%/);
    return match ? Number(match[1]) : 0;
  }

  async waitUntilFinished(timeout = 60000) {
    await this.container.waitFor({ state: 'detached', timeout });
  }
}

module.exports = { SplashScreenPage };
