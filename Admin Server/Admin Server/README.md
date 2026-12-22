# QueryGrid Admin Server

## Docbase installation status

Docbases are loaded from `C:\QueryGrid\product\27.1\config\qgServerInfo.json`
(or the file specified by `QUERYGRID_SERVER_INFO`).
When `admin_server` is missing or set to `"not installed"`, the sign-in screen
displays "Admin Server is not installed in the selected docbase" instead of
the credential fields and sign-in button.

Run the configuration regression test with `node --test electron/server-api.test.cjs`.

## Desktop color palette

The five desktop renderers import `src/palette.css` from this application.
Use its `--qg-*` tokens for new UI colors so primary actions, focus indicators,
surfaces, and status messages stay consistent. Build each renderer from the
shared workspace layout so Vite can bundle the stylesheet into its output.