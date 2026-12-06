# Separate migration artifact

`Dockerfile.migrate` builds a separate operator-invoked image. It installs the
existing lockfile-pinned Prisma CLI, its dependencies and the actual `prisma`
directory; it does not change the application runtime image or run migrations
at build or application startup. Build from `backend`:

```sh
docker build -f Dockerfile.migrate -t veroha-migrate:local .
```

The entry point runs only `prisma migrate deploy`. It requires an explicitly
supplied `DATABASE_URL` with exactly one `sslmode=require` and one
`sslaccept=strict`, disallows `host`, `sslcert` and `sslrootcert` overrides,
and uses system trust. Independently supply the approved non-secret
`MIGRATION_TARGET_HOST` and `MIGRATION_TARGET_DATABASE` environment variables.
The host must exactly match the URL's canonical lowercase hostname (no port);
the database must exactly match its decoded, single path segment. Neither may
be empty; slashes in the database name are unsupported. A mismatch or malformed
value fails before Prisma starts, without printing the supplied values. These
checks do not establish authorization or the identity of the target: obtain
the expected values independently from the approved deployment plan, and
restrict who can change the environment and invoke the image. They do not
pin the port or Prisma `schema` parameter; review those separately.

As in the application image, the AWS `ap-south-1` RDS
bundle is fetched over HTTPS, checked against the pinned SHA-256 digest and
installed into that store. The runtime runs as UID/GID 1000, with root-owned
application files. Never bake or pass credentials as build arguments or put
them in command arguments, source, image, logs or plaintext task definitions.
Use an approved secret-injection mechanism and restrict access to task
metadata and logs. Prisma output may contain database host/name or diagnostic
details; treat it as operationally sensitive.

Before any deployment, build and scan this artifact and test that exact image
against a fresh, disposable, isolated PostgreSQL instance. Use TLS with a
test CA trusted by the test container and a matching hostname; do not weaken
the entry point's TLS checks. Verify all three migrations and `_prisma_migrations`,
rerun to confirm no pending migrations, and test that an untrusted CA and a
wrong hostname fail. Inspect the image's UID, installed CLI version, migration
files and CA trust. No such test proves RDS connectivity. Do not mount an
untrusted CA or override system trust in an RDS deployment.

Actual environment migration is a separate, approval-gated operation: confirm
account, target, identity, migration history, backup and recovery plan, and
use a dedicated migration role with only the required DDL privileges. The
catalog-details migration locks `products` and deliberately fails if it is
nonempty; it needs a separately approved data migration in that case. Review
locking and failure recovery before execution. Do not automatically retry a
failed migration or use `migrate resolve` without investigation and approval.
No DEV or production migration is authorized by building this image.

## Local verification: 2026-12-06

The local ARM64 image and emulated AMD64 image both applied all three
migrations to disposable PostgreSQL 16 over strict TLS; the patch version was
not recorded. A second run found no pending migrations; a wrong hostname and
an untrusted CA were rejected. The
test used temporary test CA trust, not the RDS trust path. The AMD64 image ID
was `sha256:c57756f62c356768cf074f85421691cf6b3115700915dfddbff382fc5a947881`;
its migration file hashes matched the repository. This local ID is not a
registry digest. The single-manifest image built from the same cached
configuration and filesystem layers was pushed to ECR as
`migration-8f84003-20261206-amd64`, digest
`sha256:2020ba2e4bae1f7d942bfd9d3f12ec5bcfafc95d0f495cdaf53c82d394924e00`.
Its ECR Basic scan completed at 16:17:37 +05:30 with zero findings. It has
not been tested against RDS; zero scan findings are not a security approval.
Repeat verification on the exact approved deployment artifact.

## DEV database readiness checklist

- [ ] Confirm the AWS account, dedicated `veroha-dev-postgres` endpoint,
  database name, intended port and schema, and inspect live migration history
  and existing data through an approved private connection.
- [ ] Verify the RDS regional CA chain and hostname from the intended task
  environment. Require Prisma's `sslmode=require&sslaccept=strict` and test
  wrong-host and untrusted-CA rejection without disabling verification.
- [ ] Create and verify separate least-privilege migration and application
  database roles and a dedicated application secret. Never use the RDS master
  secret as the application secret.
- [ ] Review exact Secrets Manager permissions and test retrieval without
  exposing secret values. For ECS `secrets` injection, the **execution role**
  retrieves the secret; grant the task role `GetSecretValue` only if reviewed
  application code retrieves that specific secret itself.
- [ ] Verify a recoverable, sufficiently recent DEV backup and rehearse
  restoration; define the failure and recovery procedure. Rehearse migrations
  and recovery against disposable PostgreSQL 18 before targeting DEV RDS 18.
- [ ] Review all SQL and live data. The migrations contain no `DROP` or
  `TRUNCATE`; catalog details takes an exclusive lock and requires an empty
  products table. Foreign-key cascades affect future deletes. Obtain approval
  for destructive or irreversible changes.
- [ ] Review and test an isolated, one-time ECS task definition, immutable
  scanned image, private networking, role permissions, log handling and exit
  status. Run one serialized migration only after all gates and approvals.
