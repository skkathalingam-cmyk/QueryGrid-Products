# QueryGrid License Services 27.1 (QGLS)

Spring Boot 4.1 / Java 21 service that manages **license partitions** (pools of counters with a validity period, min. 30 days) and the **client licenses** issued from them.

## External configuration

Settings are loaded from `serverDatabaseInfo.json` **before** the Spring context starts
(`config/ExternalConfigEnvironmentPostProcessor`). Non-blank values override `application.properties`; omitted/blank values keep the defaults.

| JSON field           | Spring property                            |
|----------------------|--------------------------------------------|
| `url`                | `spring.datasource.url`                    |
| `username`           | `spring.datasource.username`               |
| `password`           | `spring.datasource.password`               |
| `driverClassName`    | `spring.datasource.driver-class-name`      |
| `hibernateDdlAuto`   | `spring.jpa.hibernate.ddl-auto`            |
| `hibernateDialect`   | `spring.jpa.properties.hibernate.dialect`  |
| `systemUsername`     | `qgls.system-user.username` (admin login)  |
| `systemUserpassword` | `qgls.system-user.password` (admin login)  |
| `port`               | `qgls.backend-server.port` (informational) |
| `LSPort`             | `server.port` (this service's port)        |

File lookup (first match wins):

1. `qgls.external-config.location` (explicit path, e.g. `--qgls.external-config.location=/etc/qgls/serverDatabaseInfo.json`)
2. Packaged JAR: `<jar-dir>/conf/serverDatabaseInfo.json`, then `<jar-dir-parent>/conf/serverDatabaseInfo.json`.
   For a JAR in Tomcat's `serverapps` folder, this includes Tomcat's sibling `conf` directory.
3. Development (`target/classes`): `target/conf/serverDatabaseInfo.json`, then `<project>/conf/serverDatabaseInfo.json`

Missing file → warning, defaults are used. Unreadable/malformed file → startup fails. Secret values are never logged.
Set `qgls.external-config.enabled=false` to skip loading (the test profile does this).

### Deployment layout

```
qgls/
├── Querygrid_License_Services_27.1-0.0.1-SNAPSHOT.jar
└── conf/
    └── serverDatabaseInfo.json      (copy from conf/serverDatabaseInfo.json.example)
```

For a Tomcat deployment where the JAR is in `tomcat/serverapps/`, the config can instead be placed in `tomcat/conf/serverDatabaseInfo.json`.

Run with `java -jar Querygrid_License_Services_27.1-0.0.1-SNAPSHOT.jar`. The MySQL database in `url` must exist; tables are created by Hibernate (`hibernateDdlAuto: update`).

## Using the service

Base URL: `http://127.0.0.1:<LSPort>/qg-ls`

The service listens on `127.0.0.1` only (`server.address` in `application.properties`), so it is reachable from this machine but not from the network.

* **Admin REST API** – `/qg-ls/api/partitions/**` (HTTP Basic, system admin).
  * `GET|POST /api/partitions`, `GET|PUT|DELETE /api/partitions/{partitionId}`
  * `GET|POST /api/partitions/{partitionId}/clients`, `GET|DELETE .../clients/{clientId}`
  * `POST .../clients/{clientId}/secret` – regenerate the client secret (FLOATING only; SIMPLE and CRYPTO return HTTP 400)
  * `GET .../clients/{clientId}/license` – download `querygrid-license.lic`
* **Client endpoints** (no admin login):
  * Floating authorization URL: `GET /qg-ls/licenses/{partitionId}/getcertificate?client_id=<client_id>&client_secret=<client_secret>` → `.lic` JSON (200); HTTP 401 for unknown/deleted clients or a wrong/rotated secret; HTTP 403 when the partition has expired or is not yet active
  * Key verification (CRYPTO utilization): `POST /qg-ls/licenses/{partitionId}/verify` with `{"clientId":"<id>","licenseKey":"<key>"}`. No client secret is required or generated for CRYPTO. Partition validity and the server-derived cryptographic key are still checked.
  * FLOATING verification through `/verify` still requires `clientId`, `clientSecret`, and `licenseKey`.
  * SIMPLE remains intended for offline use. If `/verify` is called, it uses only `clientId` and `licenseKey`, checking key validity and partition dates.

### Key standards

| Standard   | Key sizes        | Key derivation                                              |
|------------|------------------|-------------------------------------------------------------|
| `SIMPLE`   | 12               | SHA-256 of the license claims + per-license salt (offline)  |
| `CRYPTO`   | 12, 16, 20       | SHA-256 of an RSA-2048 signature by the server private key; verified via `/verify` |
| `FLOATING` | 12, 16, 20, 24   | As CRYPTO; certificate served through the authorization URL |

Keys are uppercase hex in groups of four (e.g. `4A9C-8E2F-1B7D-6A0F-93E5`). Only FLOATING uses client secrets, shown once and stored as BCrypt hashes. SIMPLE and CRYPTO issuance omit `clientSecret` and store no secret hash. Existing SIMPLE and CRYPTO license keys continue to work; any legacy secret hash is ignored.

### Existing database upgrade

The `qgls_client_license.secret_hash` column must allow NULL for new SIMPLE and CRYPTO licenses.
For an existing MySQL deployment, apply this before running the updated service if the column is still NOT NULL (including deployments using Hibernate `validate` or `none`):

```sql
ALTER TABLE qgls_client_license MODIFY COLUMN secret_hash VARCHAR(120) NULL;
```

No license keys need to be reissued. Do not drop the column: FLOATING still requires it. No further schema change is needed if this upgrade was already applied for CRYPTO.

`.lic` format (download and authorization URL response):

```json
{
  "format": "querygrid-license",
  "version": 27.1,
  "licenseId": "a9c48fb01db6487f99ce99d0",
  "licenseKey": "4A9C-8E2F-1B7D-6A0F-93E5",
  "maxCounters": 10,
  "partitionId": "5f0c2b7e9a1d4c3b8e6f7a21",
  "expiryDate": "2027-01-31"
}
```

`maxCounters` is the number of counters allocated to this client license, not the parent partition's total counter pool.
`partitionId` is the parent partition and `expiryDate` (ISO `yyyy-MM-dd`) is the partition expiry date. It is exclusive: the license is invalid on and after that date.

FLOATING certificates and downloads additionally include `authorizationUrl`, for example
`http://localhost:8443/qg-ls/licenses/<partitionId>/getcertificate?client_id=<clientId>&client_secret=<client_secret>`.
The host, port, and context path come from the request (or the selected frontend service).
Downloaded files and their UI preview contain the literal `<client_secret>` placeholder; replace it with the URL-encoded client secret supplied separately. The only exception is the UI's one-time secret dialog (after issuing a FLOATING client or regenerating its secret), whose `Download .lic` action embeds the new, URL-encoded secret.
The authenticated `getcertificate` JSON response instead includes the URL-encoded secret supplied in that request, so its authorization URL is ready to use.
Treat that response as sensitive; it is returned with `Cache-Control: no-store`. The secret remains stored only as a hash, and is not recovered or included in later admin downloads.
SIMPLE and CRYPTO licenses omit `authorizationUrl`.

There is no web UI in this backend. A separate UI can be developed later and use the admin REST API.

## Build

Run `mvnw clean package` to build `target/*.jar`.
