# VEROHA Day 1 deployment status

**Historical verification:** 2026-12-02. See the later verification sections
below for checks performed on 2026-12-05 and 2026-12-06.
**Scope:** Public marketing landing page, local catalog-to-cart verification,
and the applied DEV backend foundation. No live ecommerce API is deployed.

## Verification and TLS preparation: 2026-12-06

- The existing Amplify `main` URL returned HTTP 200. The VEROHA DEV ECS service
  was active with desired/running/pending counts of 0/0/0. The dedicated,
  tagged `veroha-dev-postgres` remained private, available and protected
  against deletion. The separate `app-prod-pg` was not connected to or changed.
- The existing ALB retains its HTTP listener and has no registered backend
  targets; no customer API should be sent through it. An automated DEV RDS
  snapshot was listed as available, but restoration has not been tested.
- Using the existing authenticated root session, an AWS-backed DEV Terraform
  plan reported no changes. This plan covers the existing DEV root, not an
  unprovisioned private TLS API edge. No Terraform apply or deployment occurred.
  Root usage is an owner-authorized delivery exception, not the intended
  steady-state deployment identity.
- The backend now supports a separately configured TLS listener with a
  certificate and key supplied as files; local tests exercised a trusted
  certificate, wrong hostname and untrusted certificate. The NLB/Lambda path,
  certificate issuance, delivery and rotation are not deployed or verified.
- A private API Lambda proxy is prepared and locally tested, including
  rejection of expired certificates. No candidate NLB/ECS/API Terraform or
  certificate-distribution implementation is present; the DEV no-op plan is
  not a plan for that architecture.
- A Cognito access-token verifier and guard have local tests but protect no
  application routes. Customer OTP, signup, login and account flows are not
  implemented or deployed.
- The previous runtime and migration ECR images have completed Basic scans
  reporting no findings. They predate these backend changes and therefore do
  not establish the scan status of a newly built image.
- A new Docker image build was not attempted: the shared host reported only
  approximately 1.2 GiB available. Existing Docker resources were not pruned.

### Illustrative private API edge recurring cost

Mumbai public on-demand price catalog results, 730 hours/month, two x86
Fargate tasks at 0.25 vCPU and 0.5 GiB each, one NLB averaging one NLCU,
500,000 REST API requests and Lambda invocations, 256 MiB and 200 ms per
invocation, five short-lived certificate issuances, and two secrets:

| Incremental component | Approximate USD/month |
|---|---:|
| One short-lived AWS Private CA and five certificates | 50.29 |
| Internal NLB and one NLCU | 21.83 |
| Two Fargate tasks | 18.93 |
| REST API and Lambda | 2.27 |
| Two Secrets Manager secrets | 0.80 |
| **Illustrative incremental subtotal** | **94.12** |

With one general-purpose CA instead, the corresponding subtotal is about
USD 447.58. These estimates exclude data transfer, WAF, logs and alarms,
Secrets Manager API calls, additional issuance, tax and other usage; they are
not a spending cap or production capacity estimate. Existing infrastructure
costs are additional. For example, the current single NAT gateway costs about
USD 40.88/month before data processing, and the DEV RDS instance plus 20 GiB
gp3 storage about USD 17.95/month before backups and other charges. Free tiers
and trials are not assumed. Recalculate before approval using current usage
and the final architecture.

## Status

| Component | Status | Verified details |
|---|---|---|
| GitHub repository | PROVISIONED | [hon4785-bit/veroha](https://github.com/hon4785-bit/veroha), branch `main`; catalog/backend implementation pushed as `e72917d` |
| GitHub Actions CI | PASSED | Prior status-document commit `5ac3749` passed [run 46779084108](https://github.com/hon4785-bit/veroha/actions/runs/46779084108) |
| Amplify landing page | DEPLOYED | <https://main.d3i8hh32hc6gck.amplifyapp.com/>; HTTPS homepage and logo returned HTTP 200 |
| Amplify DEV branch | PROVISIONED AND VERIFIED | <https://dev.d3i8hh32hc6gck.amplifyapp.com/>; Terraform-managed branch, manual deployment job `1` succeeded |
| Amplify source automation | BLOCKED | Manual ZIP deployment; GitHub auto-build is disabled |
| Amplify custom domain / Route 53 | NOT CONFIGURED | No approved custom domain or hosted zone configured |
| Terraform dev state | PROVISIONED | S3 bucket `veroha-tfstate-807128273165-ap-south-1`, key `veroha/dev/terraform.tfstate` |
| Terraform DEV backend foundation | PROVISIONED AND VERIFIED | Isolated VPC, NAT, ECR, ECS cluster/service, ALB, alarms and dedicated RDS are Terraform-managed; latest no-op plan: 0 changes |
| Dedicated VEROHA RDS | PROVISIONED AND VERIFIED | `veroha-dev-postgres`, PostgreSQL 18.3, private, encrypted, deletion-protected; no application role, migrations or catalog data |
| ECS backend service | TERRAFORM ONLY / STOPPED | Service is `ACTIVE`, desired/running/pending tasks all `0`; the pushed image is not deployed |
| Backend image in ECR | PROVISIONED AND VERIFIED / DEPLOYMENT BLOCKED | `dev-e72917d-amd64`, `linux/amd64`, digest `sha256:16e7025a602b289160c42986d2e9e64c9579ae47c66fe0943bf231438fe2eb04`; scan completed with 6 HIGH, 9 MEDIUM, and 5 LOW findings |
| Candidate backend image in ECR | SCANNED / DEPLOYMENT BLOCKED | `dev-security-candidate-20261206-amd64`, `linux/amd64`, digest `sha256:564f8f95c17848d5749c892961667f5b95de1e6ca775a6844c73d241a989d352`; scan completed with 4 HIGH and 2 MEDIUM findings |
| Hardened backend candidate in ECR | SCANNED / DEPLOYMENT BLOCKED | `dev-security-hardening-20261206-amd64`, `linux/amd64`, digest `sha256:851aa20cc6fb9af1facaf928f1dc2deba71f22ab7c365f406591c75518f12937`; scan completed with 4 HIGH and 2 MEDIUM findings |
| System-linked backend candidate in ECR | SCANNED / DEPLOYMENT BLOCKED | `dev-security-systemnode-20261206-amd64`, `linux/amd64`, digest `sha256:0b1764b071899f123ba006a3fa09fec092689ff8488fece44fc4649499a4b44e`; ECR Basic scan completed with no findings, subject to independent review |
| Updated backend candidate in ECR | SCANNED / DEPLOYMENT BLOCKED | `dev-security-minimatch-scan-20261206-amd64`, `linux/amd64`, digest `sha256:b9da871b1fbd2c00526f20cb4cdd575d15bde68e31d645b011706666f644f01f`; ECR Basic scan completed with no findings, subject to independent review |
| RDS TLS backend candidate in ECR | SCANNED / DEPLOYMENT BLOCKED | `dev-security-rds-tls-final-20261206-amd64`, `linux/amd64`, digest `sha256:dc8c2958c7072cf37af0a92b2a89b5e829dd3cecdbec9d04c9f8806270a3a027`; ECR Basic scan completed with no findings, subject to independent review |
| ALB backend endpoint | BLOCKED | No ACM certificate or DNS; `backend_endpoint` is null. HTTP returns 503 for `/health` and catalog paths because there are no tasks |
| Product catalog | IMPLEMENTED LOCALLY / NOT DEPLOYED | Product API and migrations tested against disposable PostgreSQL; synthetic data only |
| Guest cart | IMPLEMENTED LOCALLY / NOT DEPLOYED | Desktop and mobile real-browser flows passed against the local API and disposable PostgreSQL; AWS cart remains disabled |
| Cognito / Razorpay / checkout | BLOCKED | Not implemented or provisioned |
| Existing `app-prod-pg` RDS | PROVISIONED (pre-existing) | Not modified or connected; ownership is unconfirmed |
| Existing `app-dev-ec2` | PROVISIONED (pre-existing) | Not modified |
| WAF / CloudTrail | BLOCKED | No VEROHA WAF or CloudTrail trail was verified |

## Amplify landing page

- App: `veroha-web` (`d3i8hh32hc6gck`) in `ap-south-1`, platform `WEB`.
- Branch: `main`, stage `PRODUCTION`, manual deployment job `2` succeeded
  for frontend commit `765db91`. The homepage HTML matched the built artifact
  and the logo matched the previously deployed logo.
- The site is a static-exported brand landing page, not an ecommerce storefront.
- The VEROHA logo at `/brand/veroha-logo.png` returned HTTP 200.
- Deployment is not connected to GitHub; later updates require a manual build and upload.
- No custom domain is configured. The Amplify default domain uses HTTPS.
- No catalog API is configured and the homepage catalog link is hidden. Cart
  is disabled; direct requests to its static page say it is unavailable.
- DEV is a separate `DEVELOPMENT` branch with automatic builds disabled.
  Its public static site contains the catalog UI but no API endpoint or
  product data; the catalog explicitly reports that it is not configured.
  `/products` and `/product?slug=...` served the correct static shells in
  DEV, including direct refresh; an unknown path ended in HTTP 404. The
  production `main` deployment is separate.
- The owner subsequently selected the existing `main` URL as the sole URL
  for use. The DEV branch remains provisioned; deleting it requires approval.
- The previous `main` deployment job `1` artifact was downloaded into the
  session workspace and checked against the prior live homepage and logo.
  Rollback would require a separately authorized manual deployment.

## Terraform state

- Bucket versioning is enabled.
- Default server-side encryption is AES-256.
- S3 public access is blocked.
- Bucket policy denies non-TLS requests.
- State uses the native S3 lock file (`use_lockfile = true`).
- The dev backend configuration is local and ignored by Git.
- The remote state manages the isolated DEV foundation. Terraform applied the initial resources and a follow-up three-resource plan; the latest refresh plan reported zero changes and zero destroys.
- The Amplify DEV branch is managed separately at key
  `veroha/amplify-dev/terraform.tfstate`. Its plan created one branch, and a
  subsequent refresh plan reported no changes. The existing Amplify app and
  its production branch remain outside this Terraform root.

## Security and readiness

- AWS operations used the short-lived AWS CLI console-login session for the account root principal. The owner explicitly authorized temporary root use for the critical delivery; this is not an acceptable steady-state deployment identity. Replace it with a least-privilege role.
- No root access keys were created. AWS credentials and GitHub tokens were not committed.
- Existing RDS `app-prod-pg` remains private, encrypted, and deletion-protected. It has one-day backup retention, is not Multi-AZ, has no managed master secret reported, and was not accessed or changed.
- No database connection, product/catalog, customer authentication, cart, checkout, payment, order, or admin workflow is live.
- The current DEV infrastructure code intentionally keeps ECS at desired count zero. The public ALB has an HTTP listener that forwards only `/health` to the empty target group and returns 503 for other paths. No HTTPS listener, API endpoint output, API task, or deployed backend image exists; the ECR image remains undeployed pending scan remediation and other prerequisites. A validated ACM certificate and hostname are prerequisites to enabling HTTPS; WAF is not included in this DEV milestone.
- The new `veroha-dev-postgres` is available, PostgreSQL 18.3, private, encrypted and deletion-protected. It has not been migrated or seeded. The pre-existing `app-prod-pg` remains in its separate VPC, available and private; it was not modified or connected to.
- The ECR repository uses immutable tags and scan-on-push. The AMD64 single-manifest image tagged `dev-e72917d-amd64` was pushed and verified at digest `sha256:16e7025a602b289160c42986d2e9e64c9579ae47c66fe0943bf231438fe2eb04`. Its scan completed with 6 HIGH, 9 MEDIUM and 5 LOW findings. HIGH findings include CVE-2026-53613, CVE-2026-53615, CVE-2026-85091, CVE-2025-6020, CVE-2026-78410 and CVE-2026-84243. Do not deploy this image until findings are assessed and remediated. The earlier `dev-e72917d` OCI image index remains in ECR but is unsupported by the configured scanner; both tags are immutable and must not be deleted without approval. No AWS credentials were written to Docker configuration.
- Local desktop and iPhone-emulated browser tests exercised Home → Products → Product Details → Add to Cart → server-calculated subtotal → quantity update/removal. Data was synthetic and local only; it is not evidence of a deployed customer journey.
- The latest Terraform plan was a no-op. No current AWS cost estimate was generated; the NAT gateway, ALB and RDS incur ongoing charges.
- Guest-cart endpoints default to disabled and cannot be enabled in the
  production runtime. Distributed abuse controls, retention operations and a
  safer browser credential design must be reviewed before public use.
- Do not describe the VEROHA ecommerce platform as production-ready. Only the marketing landing page is publicly deployed.

## Verification commands

- Frontend under Node 22: `npm ci`, `npm run lint`, `npm run typecheck`,
  `npm test`, `npm run build`, `npm run test:e2e`, and
  `npm audit --audit-level=high` all passed. Unit tests: 17 passed;
  desktop/mobile Playwright tests: 12 passed; audit: zero vulnerabilities.
- Backend under Node 22: `npm ci`, `npm run lint`, `npm run typecheck`,
  `npm test`, Prisma validation, `npm run build`, and
  `npm audit --audit-level=high` passed. Unit tests: 96 passed, 7 skipped;
  the skipped suites require opt-in disposable PostgreSQL. The audit reports
  17 moderate development-dependency advisories but no high/critical findings.
- Optional disposable PostgreSQL tests applied the migrations and exercised
  catalog/cart persistence. A separate local API/Playwright journey passed on
  desktop and iPhone-emulated mobile, including backend-calculated totals,
  quantity updates and removal; only synthetic local data was used.
- Backend Docker image build passed. Its pruned production dependencies had
  zero reported vulnerabilities. ECR contains the verified AMD64
  `dev-e72917d-amd64` image at digest
  `sha256:16e7025a602b289160c42986d2e9e64c9579ae47c66fe0943bf231438fe2eb04`;
  the completed scan reported 6 HIGH, 9 MEDIUM and 5 LOW findings. The
  image is not deployed.
- Terraform foundation: `fmt -check`, `validate`, and seven offline plan tests
  passed. Amplify DEV Terraform validation and two mocked tests passed.
  The latest AWS-backed plan was a no-op; the final apply added three
  resources, with zero changes or destroys.
- Earlier AWS read-only checks recorded an empty ECR repository before the
  subsequent image push and scan recorded above. The same earlier checks
  recorded zero ECS tasks, the target group associated with the ALB, RDS
  available, and HTTP 503 for both tested ALB paths. These observations are
  historical, not evidence of current state.
- The Amplify `main` homepage and logo previously returned HTTP 200 over
  HTTPS. No Amplify deploy, API connection, DNS change or custom-domain
  change was made during this cycle.
- GitHub Actions run `46779084108` completed successfully for documentation
  commit `5ac3749`.

## AWS-provided endpoint request: 2026-12-06

- A further [TLS options assessment](../architecture/aws-endpoint-origin-tls-assessment.md)
  identifies VPC Lattice's AWS-managed service hostname as a candidate for
  verified proxy-to-private-service TLS without a custom domain or private CA.
  Its target connections and ALB target connections do not validate target
  certificates. The composition is not deployed or integration-tested.
- Default-off monitoring preparation passed Terraform validation and 11 mocked
  tests. Its default DEV plan was a no-op; an opt-in plan for ALB access logs
  and Container Insights reported six additions, two changes and no destroys.
  No apply occurred. That plan does not create an alarm while desired count is
  zero, configure an SNS recipient, or solve empty target-group detection.
  The proposed log lifecycle deletes objects after 30 days and requires a
  retention and privacy decision before use.
- The owner rejected HTTP origin traffic even for DEV. Terraform now rejects
  enabling the historical HTTP-only CloudFront experiment. The default live
  plan remains a no-op, ECS remains at zero, and no TLS API origin has been
  provisioned or integration-tested.
- A separate non-root migration image now packages Prisma 6.19.3 and all three
  migration files. Local ARM64 and emulated AMD64 images applied and rechecked
  the migrations against disposable PostgreSQL over strict TLS; wrong hostname
  and untrusted   CA were rejected. The migration runner also rejects mismatched
  target host/database before starting Prisma. The equivalent single-manifest
  AMD64 image was pushed as `migration-8f84003-20261206-amd64`, digest
  `sha256:2020ba2e4bae1f7d942bfd9d3f12ec5bcfafc95d0f495cdaf53c82d394924e00`;
  ECR Basic scan completed with zero findings at 16:17:37 +05:30. This is not
  an ECS task, deployment approval, or evidence of live RDS TLS or migration
  status. See the
  [migration artifact instructions](../../backend/MIGRATION-ARTIFACT.md).
- The existing ALB is internet-facing and access logging is disabled. The
  only VEROHA-named S3 bucket found is the Terraform state bucket; it must
  not be reused for access logs. A separate logging destination, its access
  policy, retention/privacy controls and cost require review. ECS Container
  Insights is disabled, so task-count metrics are not available for a
  desired-versus-running alarm. Existing target alarms do not detect an
  empty target group; all alarms still lack notification actions.
- Follow-up monitoring investigation: in the 14:35, 14:45 and 14:50
  +05:30 five-minute periods, ALB-generated 5xx sums and fixed-response
  counts matched at 1, 1 and 2 respectively. The listener deliberately
  returns 503 for non-health requests, and the target group is empty. This
  is consistent with fixed responses, but disabled ALB access logs prevent
  attributing individual requests or ruling out another source.
- Two DEV CloudWatch alarms were added with a reviewed Terraform plan:
  backend target 5xx and unhealthy target count. Apply added two resources,
  changed none and destroyed none; the subsequent plan was a no-op. Both
  initially reported `INSUFFICIENT_DATA` and neither has notification
  actions. See the [alarm inventory](../../infrastructure/README.md#dev-alarm-inventory)
  for thresholds, missing-data limitations and operator notification gaps.
- The dedicated DEV RDS reported available encrypted automated snapshots and
  seven-day backup retention, with a latest restorable time of
  2026-12-06 09:58:03 UTC. A restore has not been tested. The migration SQL
  contains no `DROP` or `TRUNCATE`, but changes schema and one migration takes
  an exclusive products lock and refuses a nonempty table. The live schema,
  migration history and table contents are unknown; no migration was run.
  The existing runtime image lacks the Prisma CLI and migration files, so it
  cannot run `prisma migrate deploy` as requested without a separately built,
  reviewed migration artifact and controlled bootstrap procedure.
- The owner selected the existing Amplify default HTTPS hostname and asked for
  an AWS-provided HTTPS API hostname; no custom domain purchase or DNS change
  is authorized. The frontend homepage returned HTTP 200. AWS documents
  Amplify reverse-proxy rewrites with an HTTPS destination; the current ALB
  has no HTTPS certificate or listener.
- The candidate API edge is a separate API-only CloudFront distribution with
  a VPC origin and internal ALB. It would provide a default CloudFront HTTPS
  browser endpoint without custom DNS. The proposed CloudFront-to-ALB and
  ALB-to-task HTTP connections would be private but not TLS-encrypted; this
  needs an explicit security decision before sensitive traffic. No API edge,
  HTTPS endpoint, method forwarding or origin isolation has been deployed or
  verified. Default-off Terraform and mocked tests prepare this candidate;
  AWS-managed security group creation and lookup remain unverified. See
  [ADR 0004](../architecture/adr/0004-dev-api-cloudfront-vpc-origin.md).
  A later custom domain would require certificate and DNS approval.
- A comparison in ADR 0004 also evaluates API Gateway HTTP API with VPC Link.
  Its viewer hostname provides HTTPS, but the private integration defaults
  to HTTP; verified HTTPS requires a matching origin certificate. Neither
  candidate currently verifies TLS on all origin hops. An ALB HTTPS target
  group encrypts traffic to tasks but does not validate their certificates.
  No API Gateway or CloudFront edge was provisioned.
- The candidate digest remains
  `sha256:dc8c2958c7072cf37af0a92b2a89b5e829dd3cecdbec9d04c9f8806270a3a027`;
  ECR Basic scan completed with no findings, and an independent automated
  image review found no exploitable vulnerability in its reviewed scope.
  Scan results alone are not release approval.
- Terraform 1.10.5 formatting, initialization against the existing DEV
  S3 backend, validation, 10 mocked tests and a live refresh plan with the API
  edge disabled passed; the plan reported no changes. No Terraform apply was
  run. A separate unsaved opt-in plan reported 9 additions, 1 change and no
  deletions; it is not an approval or a guarantee of later apply behavior.
  These tests do not verify the enabled edge against AWS.
- The ECS service is 0 desired / 0 running / 0 pending and its existing task
  definition still references the bootstrap image. The dedicated DEV RDS
  application secret, live TLS connectivity and controlled migrations remain
  unverified. Guest cart is production-disabled pending abuse controls.
- CloudWatch reported the DEV ALB 5xx alarm in `ALARM`, then `OK` at
  15:11:34 +05:30; it has no alarm actions. No backend log streams were
  present when inspected. Investigate the 5xx event before release; an empty
  log group is not evidence of healthy application startup.
- Cognito/OTP, address, checkout, orders, Razorpay verification and admin/RBAC
  are not implemented. Do not claim a complete ecommerce deployment.

## Domain and deployment prerequisites: 2026-12-06

- The authenticated Route 53 Domains availability checks returned `DONT_KNOW`
  for `veroha.com`, `veroha.in`, `veroha.co`, `veroha.shop`, `veroha.store`,
  `verohafragrances.com`, `verohaparfums.com` and `veroha-parfums.com`.
  Registry RDAP confirms [`veroha.com`](https://rdap.verisign.com/com/v1/domain/veroha.com)
  and [`veroha.in`](https://rdap.nixiregistry.in/rdap/domain/veroha.in)
  are registered.
  RDAP 404 responses for `.store`, `.shop` and the three `.com` alternatives
  do not prove availability or exclude registry reservation or premium pricing.
- Route 53 Domains `ListPrices` returned standard registration and renewal
  prices per year of USD 16 for `.com`, USD 8 for `.in`, USD 38 for `.co`,
  USD 43 for `.shop` and USD 42 for `.store`. Actual availability, premium
  pricing, taxes and other charges require confirmation before purchase.
  Hosted zones are billed separately. No domain was purchased and no DNS
  records or nameservers were changed.
- The applied ECS task definition still uses the bootstrap image and has no
  application secret. No ACM certificate, ALB HTTPS listener, target or API
  task exists. The private DEV database has no discovered application secret;
  its role, live connectivity, TLS and migration state remain unverified.

## TLS and dependency validation: 2026-12-06

- Reviewed the scoped `test-exclude` minimatch 10-to-11 override against
  upstream changes, peer/Node requirements and 192 representative pattern
  comparisons. It remains a temporary compatibility risk; see the
  [security review](../../SECURITY-REVIEW.md).
- Prisma strict TLS uses `sslmode=require&sslaccept=strict`; libpq-style
  `verify-full` is unsupported by the pinned Prisma engine. The image includes
  the checksum-pinned regional RDS CA roots. Local synthetic TLS tests verified
  a successful connection and rejection of an untrusted CA and wrong hostname;
  migration CLI tests also passed with valid TLS and rejected a wrong hostname.
- The dedicated DEV RDS instance is private and tagged VEROHA. Its
  least-privilege application role and secret remain unprovisioned. No RDS
  connection or migration was performed, and `app-prod-pg` was untouched.
- ACM has no issued certificate and no approved API hostname is configured.
  Terraform contains a conditional HTTPS listener and HTTP redirect, but no
  DNS or listener changes were applied. ECS remains at 0/0/0.
- Final image `dev-security-rds-tls-final-20261206-amd64` was built and scanned
  with no ECR Basic findings; independent review and deployment gates remain.
  Backend lint, typecheck, build, Prisma schema, full and production audits,
  isolated PostgreSQL integration tests, and Terraform offline tests passed.

## Development-dependency remediation: 2026-12-06

- Updated affected development-only `minimatch` instances to 11.0.10; both
  full and production-only backend npm audits report zero findings. The
  `test-exclude` override crosses its declared major-version range, so it
  needs monitoring for an upstream compatible fix. Backend lint, typecheck,
  Jest coverage (96 passed, 7 skipped), and representative coverage
  include/exclude checks passed.
- Built and pushed AMD64 manifest `dev-security-minimatch-scan-20261206-amd64`
  with digest `sha256:b9da871b1fbd2c00526f20cb4cdd575d15bde68e31d645b011706666f644f01f`.
  ECR Basic scanning completed at 12:44:09 +05:30 with no findings. The
  platform-only tag excludes the build attestation; the separate OCI index
  `dev-security-minimatch-20261206-amd64` includes it, but ECR Basic cannot
  scan the index. The new image passed local liveness; database integration
  was not retested for this build.
- Deployment remains blocked by independent security review, database
  credentials/TLS and HTTPS prerequisites. ECS remains at zero.

## System-linked Node image candidate: 2026-12-06

- The final candidate uses Alpine 3.22 and Alpine's Node 22.23.5 package,
  dynamically linked to system OpenSSL 3.5.10 and zlib 1.4. Debian util-linux,
  dpkg and glibc are absent. BusyBox mount, umount and nsenter are non-setuid.
  The Dockerfile pins the Alpine base digest and Node package version; other
  APK versions can change between builds.
- AMD64 image `dev-security-systemnode-20261206-amd64` was pushed with digest
  `sha256:0b1764b071899f123ba006a3fa09fec092689ff8488fece44fc4649499a4b44e`.
  The ECR Basic scan completed at 12:21:40 +05:30 with no findings. A prior
  official Node Alpine candidate also scanned clear but bundled older OpenSSL
  and zlib; it is not the final candidate and is not approved for deployment.
- The final candidate passed local liveness and fresh disposable PostgreSQL
  16 migration, Prisma write, catalog read, price-constraint and synthetic
  guest-cart tests. These did not test RDS, database TLS or deployed
  credentials. The production guest-cart gate remains unchanged.
- The [security review](../../SECURITY-REVIEW.md) documents the prior findings,
  the bundled-library investigation, and remaining verification and release
  gates. An empty scanner result is not security approval. No backend
  deployment or ECS scale-up was performed.

## Hardened image candidate: 2026-12-06

- The runtime stage removes the setuid bits from `mount` and `umount` after
  installing and upgrading packages. This is a defense-in-depth measure, not
  a vulnerability fix; the assessment and outstanding reviews below apply.
- A fresh AMD64 build succeeded with the `desktop-linux` builder. Its runtime
  was verified as the non-root `node` user, with non-setuid `mount`, `umount`
  and `nsenter`, and no active `/etc/fstab` entries. A local container's
  `/health` endpoint returned `{"status":"ok"}` without a database connection.
  The local node process had no effective capabilities; file capabilities
  could not be inspected because `getcap` was unavailable. ECS runtime
  capabilities remain unverified. `dpkg-source` was absent from the runtime
  image; `login` was present.
- Against an isolated disposable PostgreSQL 16 instance, the hardened
  candidate applied all three repository migrations, wrote synthetic data
  through Prisma, served a catalog response and enforced a price constraint.
  The migration files were mounted read-only. The test containers and internal
  network were removed. RDS PostgreSQL 18, TLS and deployed credentials were
  not tested.
- ECR immutable tag `dev-security-hardening-20261206-amd64` points to
  single-manifest digest
  `sha256:851aa20cc6fb9af1facaf928f1dc2deba71f22ab7c365f406591c75518f12937`.
  The Basic scan completed at 10:08:03 +05:30 with the same four HIGH and
  two MEDIUM findings and package versions listed in the assessment below.
  Debian's separately reported glibc finding also remains unresolved. No
  finding was suppressed and no exception was approved.
- The candidate was built from uncommitted source changes. The ECS service
  remained at zero tasks during the build and push. Neither candidate is
  approved for deployment.

## Image candidate and scan: 2026-12-06

- Docker Desktop 4.100.1 was installed but stopped, and its CLI directory was
  absent from `PATH`; the earlier unavailable-tool check did not establish
  that a previous image build had failed. Docker Desktop was started and its
  `desktop-linux` builder verified with Docker 29.9.3, Buildx 0.38.1 and
  BuildKit 0.34.2. The builder supports AMD64. No unrelated Docker resources
  were removed.
- Both Dockerfile stages were changed from the floating
  `node:22-bookworm-slim` tag to `node:22.23.5-trixie-slim`, pinned to index
  digest `sha256:f0960f8dc047f358e3fb428f36ccba21732194fa5f0cac849f401e63e62fb9e6`.
  The build updates installed Debian packages and installs OpenSSL and CA
  certificates. At build time the runtime image contained util-linux
  `2.41.5-0+deb13u1`, zlib `1:1.3.dfsg+really1.3.1-1+deb13u1`, PAM
  `1.7.0-5`, glibc `2.41-12+deb13u5`, and OpenSSL `3.5.10-1~deb13u1`.
- The fresh AMD64 build succeeded. An isolated local container returned
  `{"status":"ok"}` from `/health`; this is process liveness only and did not
  test database connectivity. Backend tests passed: 96 passed, 7 PostgreSQL
  tests skipped. No production data was used.
- The new immutable ECR tag `dev-security-candidate-20261206-amd64` points to
  single-manifest digest
  `sha256:564f8f95c17848d5749c892961667f5b95de1e6ca775a6844c73d241a989d352`.
  Its ECR Basic scan completed on 2026-12-06 at 09:19:15 +05:30 with 4 HIGH
  and 2 MEDIUM findings:

  | Severity | CVE | ECR source package | Installed version |
  | --- | --- | --- | --- |
  | HIGH | CVE-2026-78410 | util-linux | `2.41.5-0+deb13u1` |
  | HIGH | CVE-2026-76642 | util-linux | `2.41.5-0+deb13u1` |
  | HIGH | CVE-2026-78408 | util-linux | `2.41.5-0+deb13u1` |
  | HIGH | CVE-2026-78409 | util-linux | `2.41.5-0+deb13u1` |
  | MEDIUM | CVE-2026-91094 | dpkg | `1.22.22` |
  | MEDIUM | CVE-2026-3184 | util-linux | `2.41.5-0+deb13u1` |

- Debian's tracker listed the candidate Trixie util-linux package as
  vulnerable to all four HIGH findings, with fixes in unstable but no Trixie
  fixed version listed at the time checked. The move to Trixie therefore
  introduces findings that Debian listed as not affecting Bookworm; do not
  interpret the lower ECR count as a security approval.
- ECR did not report the old image's glibc finding
  [CVE-2026-84243](https://security-tracker.debian.org/tracker/CVE-2026-84243)
  on the candidate. However, Debian's tracker listed candidate glibc
  `2.41-12+deb13u5` as vulnerable. This discrepancy and the applicability of
  all findings require review. The other old HIGH findings absent from the
  new scan are not thereby independently proven remediated.
- The ECR upload used a temporary credential helper that obtains the ECR
  authorization token in memory; no token was written to Docker configuration.
  ECS remained at desired/running/pending `0/0/0` after the upload. Neither
  image is approved for deployment. HTTPS, database credentials, migrations,
  database connectivity and security review remain prerequisites.
- All three migrations were applied and reported up to date on a fresh,
  isolated PostgreSQL 16 instance. The initial AMD64 candidate wrote
  synthetic data with Prisma, served it through the catalog API, and
  enforced a price constraint. The disposable network and database were
  removed. This did not test the guarded PostgreSQL suites, RDS PostgreSQL 18,
  TLS, or deployed credentials.

### Candidate finding assessment

The following assessments are not accepted exceptions. Debian's tracker
listed no Trixie fixes for these findings when checked on 2026-12-06. The
fixed versions listed below are from Debian unstable, not approved upgrades
for this image.

| Finding | Required conditions and proposed controls | Debian unstable fix |
| --- | --- | --- |
| HIGH [CVE-2026-78410](https://security-tracker.debian.org/tracker/CVE-2026-78410) | Requires an authorized restricted bind mount and control of the source or ancestor. Remove setuid from mount utilities and prohibit such fstab entries. | util-linux `2.42.3-1` |
| HIGH [CVE-2026-76642](https://security-tracker.debian.org/tracker/CVE-2026-76642) | Requires a failed mount helper and privileged post-mount hooks. Remove setuid from mount utilities and prohibit those configurations. | util-linux `2.42.3-1` |
| HIGH [CVE-2026-78408](https://security-tracker.debian.org/tracker/CVE-2026-78408) | Requires a privileged operator to invoke `nsenter --join-cgroup` against an attacker-controlled target. Prohibit that operation; nsenter being non-setuid does not prevent privileged use. | util-linux `2.42.4-1` |
| HIGH [CVE-2026-78409](https://security-tracker.debian.org/tracker/CVE-2026-78409) | The restricted-user path requires an authorized `X-mount.subdir` entry and Linux 6.15 or later. Remove setuid from mount utilities and prohibit that entry. Resolve the discrepancy between Debian's Trixie status and the upstream affected-version range. | util-linux `2.42.3-1` |
| MEDIUM [CVE-2026-91094](https://security-tracker.debian.org/tracker/CVE-2026-91094) | Requires unpacking a malicious 3.0 quilt source package. Do not unpack untrusted source packages; verify the relevant binary and runtime usage. | dpkg `1.23.12` |
| MEDIUM [CVE-2026-3184](https://security-tracker.debian.org/tracker/CVE-2026-3184) | Requires the `login -h` path and affected host-based PAM rules. Do not expose that login path or rely on those rules. | util-linux `2.42-1` |
| HIGH [CVE-2026-84243](https://security-tracker.debian.org/tracker/CVE-2026-84243), not reported by ECR | Debian lists candidate glibc as vulnerable. Exploitation requires attacker-controlled `LANGUAGE`, a non-C locale, a readable crafted catalog and a gettext trust boundary. Sanitize locale environment and prevent untrusted catalog placement; the image's initial POSIX locale alone is not proof of safety. | glibc `2.43-8` |

The initial candidate ran as the non-root `node` user, had setuid `mount` and
`umount`, non-setuid `nsenter`, and no active `/etc/fstab` entries. Removing
the mount utilities' setuid bits is defense in depth, not a package fix or
scanner suppression. It does not prevent privileged callers or callers with
sufficient capabilities and does not address nsenter, dpkg, login or glibc.
Verify final executable modes and capabilities, fstab, runtime capabilities,
privileged execution paths and application functionality in any replacement
candidate. A security owner must review each residual risk before deployment.

## Read-only verification and image findings: 2026-12-05

- The authenticated caller was the root principal in account `807128273165`.
  The AWS CLI had no default region configured; checks explicitly used
  `ap-south-1`.
- The DEV Terraform state object was accessible in S3. Only object metadata was
  checked; no Terraform plan or state-content review was performed.
- ECR repository `veroha-dev-backend` was accessible, with immutable tags and
  scan-on-push. The recorded AMD64 tag still points to the recorded digest.
- ECS service `veroha-dev-backend` was active with desired, running and pending
  counts of zero. Both `veroha-dev-postgres` and `app-prod-pg` were available,
  private and deletion-protected according to RDS metadata. Neither database
  was connected to or modified. No ACM certificate was listed in the region.
- The recorded image's completed ECR scan reported 6 HIGH, 9 MEDIUM and 5 LOW
  findings. The HIGH findings identify these source packages and installed
  versions; this does not establish which binary packages or layers need
  changing:

  | CVE | ECR source package | Installed version |
  | --- | --- | --- |
  | CVE-2026-53613 | util-linux | `2.38.1-5+deb12u3` |
  | CVE-2026-53615 | util-linux | `2.38.1-5+deb12u3` |
  | CVE-2026-85091 | zlib | `1.2.13.dfsg-1` |
  | CVE-2025-6020 | pam | `1.5.2-6+deb12u2` |
  | CVE-2026-78410 | util-linux | `2.38.1-5+deb12u3` |
  | CVE-2026-84243 | glibc | `2.36-9+deb12u14` |

- Debian's security tracker lists Bookworm fixed source versions for
  [CVE-2026-85091](https://security-tracker.debian.org/tracker/CVE-2026-85091)
  (`1:1.2.13.dfsg-1+deb12u1`) and
  [CVE-2025-6020](https://security-tracker.debian.org/tracker/CVE-2025-6020)
  (`1.5.2-6+deb12u3`). For
  [CVE-2026-78410](https://security-tracker.debian.org/tracker/CVE-2026-78410),
  it lists Bookworm as not affected; reconcile this with ECR before deciding
  whether the finding applies. The tracker did not list a Bookworm fixed
  version for [CVE-2026-53613](https://security-tracker.debian.org/tracker/CVE-2026-53613),
  [CVE-2026-53615](https://security-tracker.debian.org/tracker/CVE-2026-53615)
  or [CVE-2026-84243](https://security-tracker.debian.org/tracker/CVE-2026-84243)
  in the checked advisory tables. Absence of a listed fix does not establish
  that none exists. Assess applicability and fixes using authoritative
  package and image evidence.
- No replacement image was built or scanned: no Docker-compatible build tool
  was available. No AWS resources were changed and no task was deployed.

## Image scan evidence needed before remediation

The recorded scan identifies source packages and installed versions as noted
above, but does not establish the affected binary packages or image layers.
The original image used a floating base tag; the candidate pins its base
digest but installs OS packages from unpinned repositories. A later rebuild
therefore cannot be assumed to reproduce either image.

Preserve the scanner type, scan status and timestamp, digest, and for each
finding its CVE, severity, package and installed version, fixed version (if
available), affected layer/origin, and source reference. Handle account and
repository metadata according to access policies; do not commit credentials.
Security should map each HIGH finding to a verified remediation or documented
exception, then review and rescan a new immutable candidate before any
deployment decision. A package audit alone is not a substitute for an image
scan. Do not delete the recorded immutable images or enable ECS tasks as part
of evidence collection.
