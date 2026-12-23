'use strict';

const { InstallerScreen } = require('./InstallerScreen');

class LicenseAgreementPage extends InstallerScreen {
  constructor(page) {
    super(page);
    this.welcome = page.locator('.welcome-instruction.important');
    this.licenseBox = page.locator('.license-box');
    this.licenseTitle = this.licenseBox.locator('.license-box-header h3');
    this.licenseText = this.licenseBox.locator('.license-box-content');
  }

  option(label) {
    return this.page.getByRole('radio', { name: label, exact: true });
  }

  async accept() {
    await this.option('I accept the terms of the license agreement.').check();
    await this.click('Next');
  }
}

module.exports = { LicenseAgreementPage };
