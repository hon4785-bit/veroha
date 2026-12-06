# Backend image security review

**Reviewed:** 2026-12-06. **Decision: deployment remains blocked.**

## Candidate

The AMD64 image `dev-security-rds-tls-final-20261206-amd64` has digest
`sha256:dc8c2958c7072cf37af0a92b2a89b5e829dd3cecdbec9d04c9f8806270a3a027`.
ECR Basic scanning completed at 13:41:01 +05:30 and reported no findings.
This is not a comprehensive vulnerability assessment or a deployment
approval. The image was built from the current Dockerfile, source and
dependency lock. This single-platform build did not produce an attestation.

The candidate uses Alpine 3.22 with Alpine's Node 22.23.5 package, rather
than Debian Trixie or the official Node Alpine image. The base image digest
and Node package version are pinned; other APK packages are resolved and
upgraded at build time. Alpine 3.22 main is supported until
[2027-05-01](https://www.alpinelinux.org/releases/); Node 22 reaches end of
support on [2027-04-30](https://github.com/nodejs/Release/blob/main/schedule.json).
Plan and test upgrades before these dates.

## Previously reported findings

The preceding Debian-based candidate's completed ECR scan reported four HIGH
and two MEDIUM findings. Debian also reported the glibc finding below, which
ECR did not report for that candidate. These findings are not present in the
new ECR scan. The new image does not contain Debian util-linux, dpkg or glibc;
it uses musl and non-setuid BusyBox utilities. The original vulnerable image
and Debian candidate remain in ECR and are not approved for deployment.

| Severity | Finding | Prior component | Candidate disposition |
| --- | --- | --- | --- |
| HIGH | [CVE-2026-78410](https://security-tracker.debian.org/tracker/CVE-2026-78410) | util-linux | util-linux absent; BusyBox mount is not setuid |
| HIGH | [CVE-2026-76642](https://security-tracker.debian.org/tracker/CVE-2026-76642) | util-linux | util-linux absent; BusyBox mount is not setuid |
| HIGH | [CVE-2026-78408](https://security-tracker.debian.org/tracker/CVE-2026-78408) | util-linux | util-linux absent; BusyBox nsenter is not setuid |
| HIGH | [CVE-2026-78409](https://security-tracker.debian.org/tracker/CVE-2026-78409) | util-linux | util-linux absent; BusyBox mount is not setuid |
| HIGH | [CVE-2026-84243](https://security-tracker.debian.org/tracker/CVE-2026-84243) | glibc | glibc absent; Node uses musl |
| MEDIUM | [CVE-2026-91094](https://security-tracker.debian.org/tracker/CVE-2026-91094) | dpkg | dpkg absent |
| MEDIUM | [CVE-2026-3184](https://security-tracker.debian.org/tracker/CVE-2026-3184) | util-linux | util-linux absent |

This addresses these package-specific findings, not all vulnerabilities in
replacement components. ECR did not report any candidate APK findings; its
coverage does not prove that Node, native addons, application dependencies or
BusyBox are vulnerability-free.

## Bundled-library investigation

The first Node Alpine candidate reported no ECR findings but bundled Node
OpenSSL 3.5.9 and zlib `1.3.1-e00f703`, despite newer system packages. Node's
bundled zlib source contained the affected `gz_write` error path for
[CVE-2026-85091](https://security-tracker.debian.org/tracker/CVE-2026-85091);
whether application paths could invoke it was not established. Node's
bundled OpenSSL source lacked the upstream fix for the LOW-severity
[CVE-2026-120666](https://openssl-library.org/news/secadv/20261201.txt);
application exposure was not established.

The new candidate's Node binary dynamically links to Alpine zlib 1.4 and
OpenSSL 3.5.10. These versions are outside the affected upstream ranges for
those two findings. The Prisma engine also resolves `libssl.so.3` and
`libcrypto.so.3` from the system. Node's native and other transitive
dependencies, including the Prisma engine, still require independent
security assessment; an empty ECR scan alone cannot close that review.

## Development-dependency findings

The earlier full backend audit reported 17 affected development-dependency
packages through `minimatch` advisories
[GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249),
[GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4),
and [GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w).
Affected `minimatch` instances were updated to 11.0.10. The `test-exclude`
override crosses its declared major-version range because no compatible
patched version was identified; Jest coverage and representative include and
exclude checks passed. Revisit this override when upstream supports a patched
version. The full and production-only backend audits now report zero findings.

`npm ls` and `npm explain` show `@jest/transform` / `babel-jest` ->
`babel-plugin-istanbul` 8.0.2 -> `test-exclude` 7.0.2, which declares
`minimatch` `^10.2.2`; the lockfile previously resolved 10.2.6. The scoped
override resolves 11.0.10 only under `test-exclude`. The latest published
`test-exclude` 8.0.0 still requests `^10.2.2`, while all published 10.x
versions are within the first advisory's affected range.

The [upstream changelog](https://github.com/isaacs/minimatch/blob/v11.0.10/changelog.md#110)
identifies a new non-recursive matcher, removed APIs including `makeRe()` and
`AST`, and some changed path matching behavior. `test-exclude` uses the named
`minimatch` function rather than those removed APIs. Neither package declares
peer dependencies; minimatch 11 supports Node 20 or 22+, and this backend
requires Node 22. Comparing 16 coverage patterns across 12 representative
paths using versions 10.2.6 and 11.0.10 found no differences; this is not
exhaustive. The override affects build/test tooling, not pruned production
dependencies, NestJS or Prisma runtime. It is retained as a tested temporary
mitigation, not a guarantee of upstream compatibility; monitor its upstream
dependency range and rerun coverage checks on upgrades.

## Database TLS review

The pinned [Prisma URL parser](https://github.com/prisma/prisma-engines/blob/c2990dca591cba766e3b7ef5d9e8a84796e47ab7/quaint/src/connector/postgres/url.rs)
does not implement libpq's `sslmode=verify-full` or `sslrootcert`; an
unsupported SSL mode can retain the default `prefer`. Production application
URLs now require `sslmode=require&sslaccept=strict` and cannot override
`host` or `sslcert`. Prisma's
[TLS builder](https://github.com/prisma/prisma-engines/blob/c2990dca591cba766e3b7ef5d9e8a84796e47ab7/quaint/src/connector/postgres/native/mod.rs)
uses native TLS verification in strict mode. The container installs the
SHA-256-pinned AWS regional RDS CA bundle as individual system trust roots.

An isolated PostgreSQL TLS test with synthetic CA certificates verified that
the runtime query engine connects with a trusted matching hostname, rejects an
untrusted CA and rejects a mismatched hostname. A separate Prisma migration
CLI test connected and applied all migrations with valid TLS and rejected a
mismatched hostname. This is not evidence of a successful RDS connection.
The migration CLI does not use application URL validation; its controlled
runtime must independently enforce strict parameters and the correct CA.

## Validation and release gates

- A further independent automated review on 2026-12-06 rechecked the ECR
  digest and completed Basic scan and identified no exploitable vulnerability
  in its reviewed scope. It confirmed the non-root runtime and dev-only
  `minimatch` override. It did not establish release approval or live RDS
  connectivity; the root AWS session and missing image attestation remain
  operational risks.
- An independent automated review on 2026-12-06 verified the ECR digest and
  completed Basic scan and reported no additional vulnerabilities in the
  reviewed image configuration and dependency override. It independently
  inspected the matching AMD64 image: Alpine 3.22.8, Node 22.23.5, OpenSSL
  3.5.10 and zlib 1.4; Node and Prisma use system SSL libraries, and the
  three installed RDS roots matched the pinned bundle. The image runs as
  `node` and exposes TCP 3000. It noted the missing build attestation and that
  the ECS task does not use a read-only root filesystem. Its full Jest run
  failed due to a local Prisma architecture mismatch; a separate run using
  native ARM64 Node 22.23.3 passed 97 tests with seven skipped. This review
  is not security-owner release approval.
- The AMD64 build and local `/health` smoke test passed. The endpoint is
  liveness only; it does not verify PostgreSQL.
- All three migrations and the catalog and cart PostgreSQL integration suites
  passed on disposable isolated PostgreSQL 16 with synthetic data. These tests
  used a test image from before the final URL-parameter guard; they did not
  cover RDS or deployed credentials.
- Backend lint, typecheck and Jest with coverage passed (97 passed, 7 skipped).
  Representative `test-exclude` include/exclude checks also passed.
- ECS remains gated at zero. A security owner must review the candidate and
  its complete dependency inventory before release.
- Separately verify the dedicated DEV database role, secret, RDS CA/TLS,
  controlled migrations, approved HTTPS hostname and ALB target health.
- The guest cart remains production-disabled pending abuse controls and a
  separate security review. No payment or production deployment is approved.
