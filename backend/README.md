# VEROHA backend

NestJS modular-monolith foundation. Node.js 22 and PostgreSQL are required for
application use. No business models or migrations are included.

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
in deployed environments, not in the image. Configure TLS and certificates for
the database connection appropriately for the deployment. `PORT` defaults to
3000 and the server listens on all interfaces.

The DEV ECS task instead receives non-secret `DATABASE_HOST` and
`DATABASE_NAME` values and builds a credential-free PostgreSQL URL with TLS
(`sslmode=require`). This is sufficient for the current process-only health
API, which does not connect to PostgreSQL. The RDS master password remains in
its AWS-managed Secrets Manager secret and is not exposed to either ECS role.
The catalog module queries PostgreSQL and cannot use this credential-free
configuration. Before enabling it against RDS, create a least-privilege
application database role/secret and configure certificate verification with
an approved RDS CA trust bundle; do not grant the task master-secret access.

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
here.
