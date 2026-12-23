# QueryGrid Admin Server

## Docbase installation status

Docbases are loaded from `<install base>\product\27.1\config\qgServerInfo.json`,
where the install base is read from `%ProgramData%\QueryGrid\installLocation.txt`
(written by the Installer) and defaults to `C:\QueryGrid`. Set
`QUERYGRID_SERVER_INFO` to point at a specific file instead.
Docbases configured for the Licensing Service (`qgLS: "configured"`) are
dedicated to QGLS and are not listed.
When `admin_server` is missing or set to `"not installed"`, the sign-in screen
displays "Admin Server is not installed in the selected docbase" instead of
the credential fields and sign-in button.

Run the configuration regression test with `node --test electron/server-api.test.cjs`.

## Licenses

- **Import License File** and **Get License Certificate** accept QueryGrid license JSON with
  optional `partitionId` and `expiryDate` (`yyyy-MM-dd`, exclusive). When `expiryDate` is present
  the license record receives `licenseExpiration` (same date, `dd-MM-yyyy`) and `isExpired`
  (today on or after `expiryDate`). Older files without these fields still import.
- An authorization URL that contains the `<client_secret>` placeholder is incomplete. The
  certificate dialog then asks for the client secret, substitutes it (URL-encoded) before the
  request, and stores the completed URL when the certificate is saved. Secrets are never logged.
- **Sync with Licensing Service** (license context menu) and **Sync all licenses** (Licenses view
  toolbar) call `POST /api/licenses/{objectId}/sync` and `POST /api/licenses/sync` and list the
  status and message for each license.
- The **New** toolbar button creates users, groups, and licenses (`POST /api/{resource}`).

The license file, URL completion, and expiry rules live in `electron/license-utils.cjs`; run
`node --test electron/license-utils.test.cjs` to check them.

## Desktop color palette

The five desktop renderers import `src/palette.css` from this application.
Use its `--qg-*` tokens for new UI colors so primary actions, focus indicators,
surfaces, and status messages stay consistent. Build each renderer from the
shared workspace layout so Vite can bundle the stylesheet into its output.