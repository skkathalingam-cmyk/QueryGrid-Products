# QueryGrid Product Test Suite

End-to-end tests for the installed QueryGrid 27.1 desktop applications. They are written in Gherkin (`.feature`) and run with Playwright (JavaScript) through [playwright-bdd](https://github.com/vitalets/playwright-bdd).

Each scenario drives the product's real `.exe`, or its Start-menu shortcut, through Playwright's Electron driver. No browser is used or downloaded.

## Layout

```
ProductTestSuite/
├─ Automation/
│  ├─ automation-features/
│  │  ├─ feature.properties                      # included tags (@<product>) - read first
│  │  └─ <product>/
│  │     ├─ *.feature                            # scenarios for the product
│  │     └─ <product>-feature.properties         # feature files that are automated
│  ├─ automation-pageobjects/<product>/          # page objects (screens and dialogs)
│  └─ automation-steps/<product>/                # step definitions (*.js)
├─ Config/
│  ├─ apps.properties                            # where each application's .exe / .lnk lives
│  ├─ playwright.config.js                       # builds one project per selected product
│  └─ scripts/
│     ├─ run.js                                  # npm test entry: select -> bddgen -> playwright test
│     ├─ featureSelection.js                     # reads the tag and feature properties files
│     ├─ fixtures.js                             # test/expect/Given/When/Then + app fixtures
│     ├─ appLauncher.js, shortcut.js             # .exe / .lnk launch and shutdown
│     └─ properties.js, products.js              # properties reader, product list
└─ node_modules/
```

The product folder names, which are also the tags, are listed in setup order:

| Folder | Tag |
|---|---|
| `installer` | `@installer` |
| `admin-server-configurator` | `@admin-server-configurator` |
| `admin-server` | `@admin-server` |
| `qgls` | `@qgls` |
| `client` | `@client` |

## How features are selected

1. [feature.properties](Automation/automation-features/feature.properties) is read first. Its `tags` list says which products run:

   ```properties
   tags=@installer, @admin-server, @qgls
   ```

2. For each tag, `<product>/<product>-feature.properties` lists that product's automated feature files. Paths are relative to the product folder, and subfolders are allowed:

   ```properties
   features=launch.feature, \
            sign-in/login.feature
   ```

3. One Playwright project is generated per product from the listed files only. Other `.feature` files in the folder are ignored.

Rules:
- Separate entries with commas. Ending a line with `\` continues the list on the next line.
- A tag that is selected but has an empty `features=` list is reported and skipped.
- The run stops with a clear message in these cases:
  - an unknown tag;
  - a tag without `@`;
  - a listed file that is missing, or is not a `.feature` file;
  - no feature files selected at all.
- `npm test -- --tags=@qgls` (or the `QG_FEATURE_TAGS` environment variable) overrides `feature.properties` for one run.
- By convention, start each feature file with its product tag (for example `@qgls`), so reports and `--grep` can filter by product.

## Configure the applications

Set the path of each application in [Config/apps.properties](Config/apps.properties):

```properties
adminServer.path=%APPDATA%\Microsoft\Windows\Start Menu\Programs\QueryGrid Admin Server.lnk
qgls.path=C:\Program Files\QueryGrid License Services\QueryGrid License Services.exe
```

- `.lnk` shortcuts are resolved to their target, arguments and "Start in" folder.
- Values are literal Windows paths. Quotes are removed and `%ENV%` variables are expanded.
- `<product>.args` and `<product>.cwd` are optional.
- `launch.timeoutMs` and `launch.closeTimeoutMs` control the start-up and shutdown waits.
- Scenarios of a product with an empty path are skipped.
- Set `QG_APPS_PROPERTIES` to use a different properties file, for example one per machine.

## Run

```powershell
npm install
npm test                          # products tagged in feature.properties
npm run test:admin-server         # one product (also test:installer, test:configurator, test:qgls, test:client)
npm test -- --tags=@qgls,@client  # ad-hoc tag selection
npm test -- --headed --grep "Sign in"   # any other Playwright test options are passed through
npm run report                    # open the HTML report
```

`npm test` runs these steps in order:
1. Validates the selection.
2. Generates Playwright tests from the selected features into `.features-gen/`. This folder is generated and git-ignored.
3. Runs them one at a time. The applications share the install folder, ProgramData and ports.

## Writing features, steps and page objects

`Automation/automation-features/qgls/sign-in.feature`

```gherkin
@qgls
Feature: QGLS sign-in

  Scenario: The sign-in screen is shown on start
    Given the QGLS application is launched
    Then the sign-in screen is visible
```

`Automation/automation-pageobjects/qgls/SignInPage.js`

```js
class SignInPage {
  constructor(window) { this.window = window; }
  get signInButton() { return this.window.getByRole('button', { name: 'Sign in' }); }
}
module.exports = { SignInPage };
```

`Automation/automation-steps/qgls/sign-in.steps.js`

```js
const { Given, Then, expect } = require('../../../Config/scripts/fixtures');
const { SignInPage } = require('../../automation-pageobjects/qgls/SignInPage');

Given('the QGLS application is launched', async ({ window }) => {});
Then('the sign-in screen is visible', async ({ window }) => {
  await expect(new SignInPage(window).signInButton).toBeVisible();
});
```

Then list `sign-in.feature` in `qgls-feature.properties`.

- **Fixtures:**
  - `window` is the application's first window.
  - `electronApp` is the running application. Use `electronApp.evaluate` for main-process checks.
- **App lifecycle:**
  - Each scenario starts a fresh instance of the application, which is closed afterwards.
  - If the application blocks closing (for example with a "close?" prompt), it is forced to exit after `launch.closeTimeoutMs`.
- **Steps scope:** a product's steps are loaded only for that product's features. Steps defined under `automation-steps/qgls` are not visible to `admin-server` features.
- **Failures:** a screenshot of the window is attached to failed scenarios.
