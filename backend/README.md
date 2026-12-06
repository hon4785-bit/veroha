# VEROHA backend

NestJS modular-monolith foundation. Node.js 22 and PostgreSQL are required.
Prisma models and migrations exist for the catalog and guest cart; there is no
authenticated cart, checkout or payment implementation.

```sh
npm ci
cp .env.example .env
# Replace the placeholders with a local, non-production PostgreSQL URL.
npm run prisma:generate
npm run prisma:validate
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

`DATABASE_URL` is mandatory at startup. Supply it via the ECS secrets mechanism
in deployed environments, not in the image. Production requires exactly one
`sslmode=require` and one `sslaccept=strict` parameter. This is deliberately
Prisma-specific: the pinned Prisma PostgreSQL connector does not implement
libpq's `sslmode=verify-full` or `sslrootcert` parameters, and an unsupported
`sslmode` silently falls back to `prefer`. The strict mode requires TLS and
validates the server certificate against system trust, including hostname
verification. The runtime image installs the AWS RDS `ap-south-1` CA bundle
into the system trust store after fetching it from AWS's regional trust store
and checking a pinned SHA-256 digest during image build. Refreshing the bundle
requires an explicitly reviewed digest update and a rebuilt/scanned image.
Production URLs cannot override the connection `host` or add an `sslcert`
trust root. Migration CLI invocations do not pass through the application's
environment validation; the controlled migration runtime must separately use
the strict URL and install the approved CA. The production runtime image does
not include the Prisma CLI.
`PORT` defaults to 3000 and the server listens on all interfaces.

For a TLS-enabled task, set `TLS_REQUIRED=true` and provide `TLS_CERT_FILE` and
`TLS_KEY_FILE` as absolute paths to the certificate chain and private key in
files readable by the non-root process. TLS 1.2 or newer is required. Missing,
invalid or mismatched material fails startup without falling back to HTTP.
The existing HTTP listener remains unchanged when no TLS settings are supplied;
do not use that mode for private-origin traffic. Provision and rotate the files
securely outside the image and Terraform state; restart or replace tasks after
rotation. The NLB/Lambda path and certificate delivery are not yet deployed or
verified.

The DEV ECS task receives non-secret `DATABASE_HOST` and `DATABASE_NAME`
values and constructs a credential-free URL with Prisma's strict TLS
parameters. The pinned regional RDS CA bundle is in the image's system trust
store. This is sufficient for the current process-only
health API, which does not connect to PostgreSQL. The RDS master password
remains in its AWS-managed Secrets Manager secret and is not exposed to either
ECS role. The catalog module requires a dedicated, least-privilege application
database role. Once provisioned by an authorized operator, its complete
PostgreSQL connection URL belongs in the dedicated
`veroha-dev-catalog-database-url` Secrets Manager secret; it must include the
correct DEV hostname/database and both required TLS parameters. ECS injects
only that secret as `DATABASE_URL`, using the execution role's resource-scoped
`GetSecretValue` permission. Never put credentials in Terraform variables,
task-definition plaintext environment, command arguments, logs, or source
control, and never grant either ECS role access to the RDS master secret.
Secret creation, database grants, migrations and connectivity verification
remain separate, approval-gated operator actions; no migration runs at startup.

`GET /health` is process liveness only (200 `{"status":"ok"}`); it does not
check PostgreSQL or establish database readiness. It may be used for an ALB
liveness check, but do not infer database availability from it. Prisma connects
lazily and disconnects on Nest shutdown; no migration is run on startup.
Plan a separate dependency-aware readiness strategy before relying on database
availability for traffic decisions.

Responses to errors have the shape `{"error":{"statusCode":400,"message":"Request could not be processed","correlationId":"..."}}`.
Each request gets a server-generated `X-Correlation-Id`; incoming values are not
trusted. Logs are JSON and intentionally omit URLs, bodies, headers, exception
details and PII. Diagnostics are deliberately limited; extend with explicitly
sanitized fields as operational needs become clear.

The Dockerfile builds a non-root ECS-compatible image, with no automatic
migration or database connection during build. Run container/image scanning and
deployment verification in the deployment pipeline; these are not configured
here. It uses Alpine's Node 22 package and system OpenSSL and zlib libraries;
the base digest and Node package version are pinned, while OS package updates
are resolved at build time. Rebuild and scan before considering deployment.
See the [security review](../SECURITY-REVIEW.md) for unresolved release gates.

## Customer authentication foundation

The customer auth module is an opt-in building block; no existing route uses
it, and it does not implement OTP delivery, login, signup, customer accounts,
or an authenticated cart. Existing catalog and guest-cart behavior is unchanged.
Set both `COGNITO_USER_POOL_ID` and `COGNITO_CLIENT_ID` to the intended customer
user pool and app client, or leave both blank. Partial or malformed configuration
fails startup. When both are absent, attempted use fails closed with 503.
These identifiers are not credentials; do not put secrets in these settings.

The exported `CustomerAuthGuard` is for explicitly protected customer endpoints
in a module importing `CustomerAuthModule`. It accepts a bearer **access token**,
verifies its RS256 signature against Cognito JWKS, the exact regional issuer
`https://cognito-idp.<region>.amazonaws.com/<pool-id>`, `client_id`, `token_use`,
required expiry and subject, and any `nbf`. ID tokens are rejected. Only the
verified issuer and subject are attached as `request.customer`; use their pair
as the identity namespace. The library fetches and caches public keys, including
refresh on an unknown key; runtime networking must permit HTTPS to that exact
Cognito issuer. JWT and JWKS failures fail closed; key-fetch/service failures
return a safe 503 and invalid tokens a safe 401. No tokens or claim contents are
logged. Global-format Cognito issuers are not accepted by this foundation.

`client_id` is the app-client check for Cognito access tokens, not authorization
to perform every operation. This foundation does not enforce OAuth scopes,
resource-bound `aud`, revocation, account status, or user/resource ownership.
Before adding a protected endpoint, define and enforce its scope, audience (if
resource-bound tokens are used), authorization and ownership policy at the
endpoint and service boundaries; set appropriate no-store and CORS policy.
JWT verification alone does not immediately revoke an issued token; decide
token lifetimes and revocation/session controls before launch. The pool, app
client, OTP/SMS design, distributed abuse protection, and deployment remain
separate decisions and have not been provisioned or verified here.

## Catalog identifiers

`GET /v1/products/:identifier` accepts an existing lowercase slug or a
canonical hyphenated UUID (case-insensitive). The response is the existing
detail contract; it does not add the database ID. Only active products are
returned. Since UUID-shaped lowercase slugs were already valid, an active
matching slug wins over an ID; if no active slug matches, a UUID is tried as
an ID. Avoid UUID-shaped slugs to prevent collisions. Other valid slugs,
including UUID-like strings, retain their existing behavior.

## Synthetic catalog seed

This is an operator-invoked development/testing tool, never a deployment step.
Build first, set `NODE_ENV` explicitly to `development` or `test` and supply
`SEED_DATABASE_URL` separately in the environment, then run:

```sh
npm run build
npm run catalog:seed
```

The command refuses production, unset/other environments, missing URLs and
non-loopback PostgreSQL hosts. It does not read `DATABASE_URL` for its target.
Confirm the target is a disposable local database with migrations applied;
loopback alone cannot prove safety (for example, an SSH tunnel could point
elsewhere). Do not use tunnels to production, production credentials or shared
databases. URLs may contain credentials; supply them securely and do not log
them. No migration or seed runs automatically.

Two explicitly synthetic products and reserved `.invalid` image URLs are
created inactive. The operation is repeatable by slug and does not overwrite
existing records, including their active state; unique SKU conflicts fail.
The two upserts are not atomic, so a failure may leave a partial seed; resolve
the conflict in the disposable database before rerunning.
Do not activate fixtures in any publicly accessible environment. A rerun
will **not** deactivate fixtures manually activated for a private test.

## Disposable catalog PostgreSQL integration test

`test/catalog.postgres.spec.ts` is skipped by default. It requires a freshly
initialized, empty, migrated private PostgreSQL cluster in a
`/tmp/veroha-catalog-test.*` directory, with its data directory at `data`,
a Unix socket in that directory, TCP disabled, and a disposable superuser
named `veroha_disposable`. Set `CATALOG_DISPOSABLE_SOCKET_DIR` to that directory
and run `npm test -- --runTestsByPath test/catalog.postgres.spec.ts`. The
suite refuses nonempty or mismatched clusters; it creates and activates
synthetic records for its HTTP checks. Never use an existing or production
cluster. Destroy only the temporary cluster after testing.

## Guest cart deployment restrictions

The guest cart is **not production-ready**. Before public production exposure,
design, deploy and verify distributed rate limiting and WAF controls for cart
creation and credential attempts. No in-process limiter or cleanup process
protects against distributed abuse or a creation burst. Establish storage
capacity monitoring, alerts and an approved cleanup schedule as well.

`ENABLE_GUEST_CART` is a server-side gate, disabled when unset or set to
`false`. When disabled, all cart paths and preflights return a safe 503 with
`Cache-Control: no-store` before cart services or cart CORS run. Use the exact
value `true` only for isolated local development/testing. Other values fail
startup; `NODE_ENV=production` with `ENABLE_GUEST_CART=true` also fails
startup. Never publicly expose a non-production instance with the flag enabled.
Production enablement requires verified distributed controls and monitoring
and a separately reviewed change to this production restriction. The flag is
not itself an abuse control.

`CART_CORS_ORIGINS` defaults to empty, disabling cross-origin cart access.
Set a comma-separated list of at most 20 exact canonical trusted origins, for
example `https://store.example`; production permits HTTPS only. In development
or test, `http://localhost:3000` (or HTTP loopback) is also permitted. Paths,
wildcards, credentials and trailing slashes are invalid and prevent startup.
Only cart GET/POST/PUT/DELETE routes and their preflights are covered; allowed
request headers are `Authorization` and `Content-Type`, with no credentialed
cookie CORS. Catalog GET behavior is unchanged. CORS is not authorization or
rate limiting; requests from non-browsers can omit Origin. Cart bearer tokens
must be protected like passwords, sent only over HTTPS, and never logged or
sent to analytics. See `docs/architecture/api-contracts.md` for the full API.

## Operator-run expired-cart cleanup

Expired carts are inaccessible but remain in PostgreSQL until removed. This
command is never run automatically. It deletes expired carts and their items
via cascade; it does not delete products or non-expired carts. Use a
least-privilege cleanup database role, an explicitly supplied
`CART_CLEANUP_DATABASE_URL` (not `DATABASE_URL`), appropriate verified database
TLS, and an approved secrets mechanism. Never print the URL. Confirm the target
database, backup and recovery plan before running. **Production deletion
requires explicit human approval for the operation.**

After `npm run build`, first inspect a dry run:

```sh
npm run cart:cleanup -- --batch-size=100
```

Provide `CART_CLEANUP_DATABASE_URL` securely in the environment. The dry run
reports at most the batch size, not the total backlog. With approval, execute
one batch:

```sh
npm run cart:cleanup -- --batch-size=100 --execute --confirm-expired-cart-deletion
```

Default batch size is 100; allowed range is 1–1,000. Each invocation performs
one bounded batch, returns only mode/count/batchSize, and exits nonzero on
failure. Expiration uses the database statement time. Deletion skips rows
locked by other operations and rechecks expiry; a zero count does not prove
the backlog is empty while rows are locked. Review results and repeat only
under the approved operational plan. Monitor backlog, locks, failures and
capacity. Dry runs are estimates and can differ from execution due to
concurrency. This command is destructive: no production execution is implied
by its inclusion here.

The cleanup SQL needs schema usage plus `SELECT` and `DELETE` on `carts`;
`FOR UPDATE` also needs an `UPDATE` privilege on at least one cart column.
The isolated PostgreSQL test used column-level `UPDATE (expires_at)`, with no
direct product or cart-item privileges; cascading deletes are performed by
the foreign key. This role can still delete carts or change expiry outside
the command, so tightly restrict access to it, independently review grants and
auditing, and do not give it to the application or automation without approval.

## Disposable PostgreSQL integration test

`test/cart.postgres.spec.ts` is skipped by default. It requires a freshly
initialized, empty, migrated PostgreSQL cluster in a private
`/tmp/veroha-cart-test.*` directory, with its data directory at `data`, a
Unix socket in that directory, TCP disabled, and a disposable superuser named
`veroha_disposable`. After building, opt in with
`CART_DISPOSABLE_SOCKET_DIR` set to that directory and run
`npm test -- --runTestsByPath test/cart.postgres.spec.ts`. The suite refuses a
nonempty database or mismatched cluster and creates synthetic data and a test
role. Never point it at an existing or production cluster; destroy only the
temporary cluster after testing. It tests representative races, not all
possible concurrency or production conditions.
