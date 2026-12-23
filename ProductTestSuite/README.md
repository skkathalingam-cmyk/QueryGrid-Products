# QueryGrid Product Test Suite

Playwright (JavaScript) end-to-end tests for the installed QueryGrid 27.1 desktop applications.
Tests drive each product's real `.exe` (or Start-menu shortcut) through Playwright's Electron
driver. No browser is used or downloaded.

## Layout

```
ProductTestSuite/
├─ config/apps.properties     # where each application's .exe / .lnk lives
├─ playwright.config.js       # one Playwright project per product, run serially
├─ src/
│  ├─ fixtures/appFixtures.js # `test` / `expect` with electronApp + window fixtures
│  └─ support/                # properties reader, shortcut resolver, app launcher, product list
├─ pages/<product>/           # page objects (screens and dialogs) per product
└─ tests/<product>/           # *.spec.js test cases per product
```

Products (in setup order): `installer`, `admin-server-configurator`, `admin-server`, `qgls`, `client`.

## Configure

Set the path of each application in [config/apps.properties](config/apps.properties):

```properties
adminServer.path=%APPDATA%\Microsoft\Windows\Start Menu\Programs\QueryGrid Admin Server.lnk
qgls.path=C:\Program Files\QueryGrid License Services\QueryGrid License Services.exe
```

- `.lnk` shortcuts are resolved to their target, arguments and "Start in" folder.
- Values are literal Windows paths; quotes are removed and `%ENV%` variables expanded.
- `<product>.args` and `<product>.cwd` are optional; `launch.timeoutMs` and `launch.closeTimeoutMs`
  control start-up and shutdown waits.
- A product with an empty path is skipped.
- Set `QG_APPS_PROPERTIES` to use a different properties file (for example per machine).

## Run

```powershell
npm install
npm test                    # all products
npm run test:admin-server   # one product (also test:installer, test:configurator, test:qgls, test:client)
npm run report              # open the HTML report
```

## Writing tests

```js
const { test, expect } = require('../../src/fixtures/appFixtures');

test('shows the sign-in screen', async ({ window }) => {
  await expect(window.getByRole('button', { name: 'Sign in' })).toBeVisible();
});
```

- `window` is the application's first window and `electronApp` is the running application
  (use `electronApp.evaluate` for main-process checks). Each test starts a fresh instance.
- The application is closed after each test. If it blocks closing (for example a "close?"
  prompt), it is forced to exit after `launch.closeTimeoutMs`.
- A screenshot of the window is attached to failed tests.
- Tests run one at a time because the applications share the install folder, ProgramData and ports.
