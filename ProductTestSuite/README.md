# QueryGrid Product Test Suite

End-to-end tests for the installed QueryGrid 27.1 desktop applications. They are written in Gherkin (`.feature`) and run with Playwright (JavaScript) through [playwright-bdd](https://github.com/vitalets/playwright-bdd).

Each scenario drives the product's real `.exe`, or its Start-menu shortcut, through Playwright's Electron driver. No browser is used or downloaded.

## Layout

```
ProductTestSuite/
â”œâ”€ Automation/
â”‚  â”œâ”€ automation-features/
â”‚  â”‚  â”œâ”€ feature.properties                      # included tags (@<product>) - read first
â”‚  â”‚  â””â”€ <product>/
â”‚  â”‚     â”œâ”€ *.feature                            # scenarios for the product
â”‚  â”‚     â””â”€ <product>-feature.properties         # feature files that are automated
â”‚  â”œâ”€ automation-pageobjects/<product>/          # page objects (screens and dialogs)
â”‚  â””â”€ automation-steps/<product>/                # step definitions (*.js)
â”œâ”€ Config/
â”‚  â”œâ”€ apps.properties                            # where each application's .exe / .lnk lives
â”‚  â”œâ”€ testdata.properties                        # test data (ports, credentials, sandbox, JDK)
â”‚  â”œâ”€ testdata.local.properties                  # machine-specific overrides (git-ignored)
â”‚  â”œâ”€ playwright.config.js                       # builds one project per selected product
â”‚  â””â”€ scripts/
â”‚     â”œâ”€ run.js                                  # npm test entry: select -> bddgen -> playwright test
â”‚     â”œâ”€ featureSelection.js                     # reads the tag and feature properties files
â”‚     â”œâ”€ featureSource.js                        # normalises the authored feature header for Gherkin
â”‚     â”œâ”€ fixtures.js                             # test/expect/Given/When/Then + app fixtures
â”‚     â”œâ”€ commonSteps.js                          # "Launch Application" / "Close Application"
â”‚     â”œâ”€ testData.js                             # test data reader and ${key} resolution
â”‚     â”œâ”€ appLauncher.js, shortcut.js             # .exe / .lnk launch and shutdown
â”‚     â””â”€ properties.js, products.js              # properties reader, product list
â””â”€ node_modules/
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

### Feature file format

Every feature file uses this header and these steps:

```gherkin
@author: SakthiBala
Feature : Installer exit confirmation
  Leaving setup always shows the in-app "Exit Setup?" confirmation.

  Scenario: Closing the window and answering No keeps the Installer open
    Given Launch Application
    When the splash screen completes
    And I request to close the application window
    Then the Exit Setup confirmation should be displayed
    When I answer "No" to the Exit Setup confirmation
    Then the screen title should be "License Agreement"
    Then Close Application
```

- **Header:** strict Gherkin rejects `@author: SakthiBala` and `Feature :`. Before generation, [featureSource.js](Config/scripts/featureSource.js) copies the listed files into the git-ignored `.features-src/<product>/`, normalising those lines (`@author:SakthiBala`, `Feature:`). Line numbers are unchanged, so reports point at the original lines.
- **`Given Launch Application`** is the first step of every scenario. It waits for the application's first window.
- **`Then Close Application`** is the last step of every scenario. It closes the application through its own UI, using the handler the product registers with `registerCloseHandler(product, fn)` from [commonSteps.js](Config/scripts/commonSteps.js). The Installer handler closes the window and answers **Yes** on the in-screen "Exit Setup?" popup. If the scenario already exited the application, the step simply checks that it is gone.

### Tags

| Tag | Meaning |
|---|---|
| `@installed` | Before the scenario, the product is seeded as already installed in the sandbox: install pointer, server configuration and `qgServerInfo.json`. |
| `@mysql` | Needs the disposable MySQL server from the test data. It is skipped when `mysql.user` is empty. Databases named `<docbase.prefix>*` and `docbase_meta_info` are dropped before the scenario. |
| `@slow` | Triples the scenario timeout. Use it for installs, docbase creation and uninstalls. |

### Test data and sandbox

- [Config/testdata.properties](Config/testdata.properties) holds the test data: ports, the MySQL server, the JDK and the docbase prefix.
- Put machine-specific values, such as MySQL credentials, in `Config/testdata.local.properties`. It is git-ignored, and its values win.
- Quoted step parameters may reference test data as `${key}`, for example `"${mysql.port}"`. Installer steps also understand `${installer.sandbox}`.
- Applications are started with `ProgramData` and `LOCALAPPDATA` redirected into `<sandbox.root>\<product>`. The sandbox is recreated before each scenario. Installs, docbases and uninstalls therefore never touch the real installation.
- Use a disposable MySQL server: the `@mysql` scenarios create and drop databases.

### Steps and page objects

- **Page objects:** `Automation/automation-pageobjects/<product>/`. One class per screen or dialog.
- **Step definitions and hooks:** `Automation/automation-steps/<product>/`. Import `Given/When/Then/Before/expect` from [fixtures.js](Config/scripts/fixtures.js).
- After adding a feature file, list it in `<product>-feature.properties`.
- **Fixtures:**
  - `window` is the application's first window.
  - `electronApp` is the running application. Use `electronApp.evaluate` for main-process checks.
  - `appEnv` holds extra environment variables for the launch. Set them in a `Before` hook.
- **App lifecycle:**
  - Each scenario starts a fresh instance of the application.
  - If the application is still running after the scenario, it is closed. If closing is blocked, it is forced to exit after `launch.closeTimeoutMs`, and on Windows the whole process tree is killed.
- **Steps scope:** a product's steps are loaded only for that product's features.
- **Failures:** a screenshot of the window is attached to failed scenarios.

### Installer coverage

The 10 Installer features are listed in [installer-feature.properties](Automation/automation-features/installer/installer-feature.properties). They cover:
- launch, splash and branding;
- the license agreement;
- service selection;
- the exit confirmation;
- the install wizard and installation run;
- configure (server information, connection, adding a docbase with validation, Licensing Service, removing a docbase);
- uninstall.

Installation runs use a sandbox server folder. In a non-packaged test build without `adminserver-checksums.json`, they verify that setup refuses to continue.
