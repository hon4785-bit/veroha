# VEROHA Day 1 deployment status

**Verified:** 2026-12-02
**Scope:** Public marketing landing page, local catalog-to-cart verification,
and the applied DEV backend foundation. No live ecommerce API is deployed.

## Status

| Component | Status | Verified details |
|---|---|---|
| GitHub repository | PROVISIONED | [hon4785-bit/veroha](https://github.com/hon4785-bit/veroha), branch `main`; catalog/backend implementation pushed as `e72917d` |
| GitHub Actions CI | PASSED | Prior status-document commit `5ac3749` passed [run 46779084108](https://github.com/hon4785-bit/veroha/actions/runs/46779084108) |
| Amplify landing page | DEPLOYED | <https://main.d3i8hh32hc6gck.amplifyapp.com/>; HTTPS homepage and logo returned HTTP 200 |
| Amplify DEV branch | PROVISIONED AND VERIFIED | <https://dev.d3i8hh32hc6gck.amplifyapp.com/>; Terraform-managed branch, manual deployment job `1` succeeded |
| Amplify source automation | BLOCKED | Manual ZIP deployment; GitHub auto-build is disabled |
| Amplify custom domain / Route 53 | NOT REQUIRED | No custom domain or hosted zone configured |
| Terraform dev state | PROVISIONED | S3 bucket `veroha-tfstate-807128273165-ap-south-1`, key `veroha/dev/terraform.tfstate` |
| Terraform DEV backend foundation | PROVISIONED AND VERIFIED | Isolated VPC, NAT, ECR, ECS cluster/service, ALB, alarms and dedicated RDS are Terraform-managed; latest no-op plan: 0 changes |
| Dedicated VEROHA RDS | PROVISIONED AND VERIFIED | `veroha-dev-postgres`, PostgreSQL 18.3, private, encrypted, deletion-protected; no application role, migrations or catalog data |
| ECS backend service | TERRAFORM ONLY / STOPPED | Service is `ACTIVE`, desired/running/pending tasks all `0`; the pushed image is not deployed |
| Backend image in ECR | PROVISIONED AND VERIFIED / DEPLOYMENT BLOCKED | `dev-e72917d-amd64`, `linux/amd64`, digest `sha256:16e7025a602b289160c42986d2e9e64c9579ae47c66fe0943bf231438fe2eb04`; scan completed with 6 HIGH, 9 MEDIUM, and 5 LOW findings |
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
- AWS read-only checks verified the ECS service is active with zero tasks,
  ECR is empty, the target group is associated with the ALB, RDS is available,
  and both tested ALB paths return HTTP 503. `app-prod-pg` remains separate,
  private and unmodified.
- The Amplify `main` homepage and logo previously returned HTTP 200 over
  HTTPS. No Amplify deploy, API connection, DNS change or custom-domain
  change was made during this cycle.
- GitHub Actions run `46779084108` completed successfully for documentation
  commit `5ac3749`.
