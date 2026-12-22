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

## Desktop color palette

The five desktop renderers import `src/palette.css` from this application.
Use its `--qg-*` tokens for new UI colors so primary actions, focus indicators,
surfaces, and status messages stay consistent. Build each renderer from the
shared workspace layout so Vite can bundle the stylesheet into its output.