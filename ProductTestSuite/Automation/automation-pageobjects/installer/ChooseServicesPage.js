'use strict';

const { InstallerScreen } = require('./InstallerScreen');

// "Choose the Services": Install when QueryGrid Server isn't installed, otherwise Uninstall/Configure.
class ChooseServicesPage extends InstallerScreen {
  constructor(page) {
    super(page);
    this.cards = page.locator('.operation-card');
    this.serviceTitles = this.cards.locator('h3');
  }

  card(service) {
    return this.cards.filter({ has: this.page.locator('h3', { hasText: new RegExp(`^${service}$`) }) });
  }

  radio(service) {
    return this.card(service).locator('input[name="operation"]');
  }

  description(service) {
    return this.card(service).locator('.operation-card-text p');
  }

  async choose(service) {
    await this.radio(service).check();
  }
}

module.exports = { ChooseServicesPage };
