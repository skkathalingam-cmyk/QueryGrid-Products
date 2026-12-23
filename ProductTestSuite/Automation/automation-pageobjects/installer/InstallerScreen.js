'use strict';

// Shared layout of every Installer screen: sidebar, content header, body and footer buttons.
class InstallerScreen {
  constructor(page) {
    this.page = page;
    this.heading = page.locator('.content-header h2');
    this.sidebarTitle = page.locator('.sidebar h1');
    this.sidebarSubtitle = page.locator('.sidebar-text p').first();
    this.sidebarVersion = page.locator('.sidebar-version');
    this.intro = page.locator('.content-body .setup-intro');
  }

  button(name) {
    return this.page.getByRole('button', { name, exact: true });
  }

  async click(name) {
    await this.button(name).click();
  }

  field(label) {
    return this.page.getByLabel(label, { exact: true });
  }

  text(value) {
    return this.page.getByText(value, { exact: true });
  }
}

module.exports = { InstallerScreen };
