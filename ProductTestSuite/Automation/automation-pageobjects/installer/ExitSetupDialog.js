'use strict';

// "Exit Setup?" confirmation. Opened by any screen's Cancel button and by closing the window
// (the main process blocks the close and asks the renderer to confirm).
class ExitSetupDialog {
  constructor(page) {
    this.page = page;
    this.dialog = page.locator('.modal-dialog').filter({ has: page.locator('h3', { hasText: 'Exit Setup?' }) }).last();
    this.title = this.dialog.locator('h3');
    this.message = this.dialog.locator('p');
    this.noButton = this.dialog.getByRole('button', { name: 'No', exact: true });
    this.yesButton = this.dialog.getByRole('button', { name: 'Yes', exact: true });
  }

  // Same path as the title-bar X / Alt+F4: BrowserWindow.close(), which the Installer intercepts.
  static async requestWindowClose(electronApp) {
    await electronApp.evaluate(({ BrowserWindow }) => {
      const [win] = BrowserWindow.getAllWindows();
      if (win) win.close();
    });
  }

  async answerNo() {
    await this.noButton.click();
  }

  // The window closes while the click is being acknowledged, so a "target closed" error is expected.
  async answerYes() {
    await this.yesButton.click({ noWaitAfter: true, timeout: 10000 }).catch((error) => {
      if (!/closed|Target|destroyed/i.test(error.message)) throw error;
    });
  }
}

module.exports = { ExitSetupDialog };
