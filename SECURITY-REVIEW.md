# Backend image security review

**Reviewed:** 2026-12-06. **Decision: deployment remains blocked.**

## Candidate

The AMD64 image `dev-security-systemnode-20261206-amd64` has digest
`sha256:0b1764b071899f123ba006a3fa09fec092689ff8488fece44fc4649499a4b44e`.
ECR Basic scanning completed at 12:21:40 +05:30 and reported no findings.
This is not a comprehensive vulnerability assessment or a deployment
approval. The image was built from uncommitted changes using a Dockerfile that
matches the current repository Dockerfile.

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

## Validation and release gates

- The AMD64 build and local `/health` smoke test passed. The endpoint is
  liveness only; it does not verify PostgreSQL.
- On isolated disposable PostgreSQL 16, all three migrations applied; Prisma
  write, catalog read, price-constraint and guest-cart tests passed using
  synthetic data. This did not test RDS, TLS or deployed credentials.
- Production npm dependencies reported zero audit findings during the
  build; 17 moderate affected development-dependency packages were reported
  before dev dependencies were pruned. A full backend `npm audit` identified
  transitive `minimatch` advisories through the Jest dependency tree; the
  17 count is not 17 independent CVEs.
  Review and remediate the development dependencies separately.
- ECS remains gated at zero. A security owner must review the candidate and
  its complete dependency inventory before release.
- Separately verify the dedicated DEV database role, secret, RDS CA/TLS,
  controlled migrations, approved HTTPS hostname and ALB target health.
- The guest cart remains production-disabled pending abuse controls and a
  separate security review. No payment or production deployment is approved.
