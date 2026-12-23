'use strict';

const { InstallerScreen } = require('./InstallerScreen');

// Configure screens after loading: Server Configuration Information, configuration options,
// Add Docbase, Remove Docbase and Configure Licensing Service.
class ConfigurePage extends InstallerScreen {
  constructor(page) {
    super(page);
    this.summaries = page.locator('.setup-summary');
    this.serverDetails = this.summaries.filter({ has: page.locator('h3', { hasText: 'Server Details' }) });
    this.configuredDocbases = this.summaries.filter({ has: page.locator('h3', { hasText: 'Configured Docbases' }) });
    this.configuredDocbaseItems = this.configuredDocbases.locator('li');
    this.optionRows = page.locator('.configure-option-row');
    this.validationError = page.locator('.content-body p.connection-status-error').filter({ hasNotText: /^Warning:/ });
    this.warning = page.locator('.content-body p.connection-status-error').filter({ hasText: /^Warning:/ });
    this.primaryCheckbox = page.getByRole('checkbox', { name: 'Set as the primary docbase' });
    this.credentials = page.locator('.setup-summary').filter({ has: page.locator('h3', { hasText: 'System administrator credentials' }) });
    this.credentialCodes = this.credentials.locator('code');
  }

  option(label) {
    return this.optionRows.filter({ hasText: label }).locator('input[type="radio"]');
  }

  optionRow(label) {
    return this.optionRows.filter({ hasText: label });
  }

  docbaseRadio(docbaseName) {
    return this.optionRows.filter({ hasText: new RegExp(`^${docbaseName} \\(`) }).locator('input[type="radio"]');
  }
}

module.exports = { ConfigurePage };
