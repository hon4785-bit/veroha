# VEROHA Day 1 deployment status

**Verified:** 2026-12-01
**Scope:** Public marketing landing page, Amplify DEV branch and development Terraform state.

## Status

| Component | Status | Verified details |
|---|---|---|
| GitHub repository | PROVISIONED | [hon4785-bit/veroha](https://github.com/hon4785-bit/veroha), branch `main` |
| GitHub Actions CI | PROVISIONED | Active; commit `4650ac509c7391a4981ffa5e58b40b0abce26db0` passed |
| Amplify landing page | DEPLOYED | <https://main.d3i8hh32hc6gck.amplifyapp.com/>; HTTPS homepage and logo returned HTTP 200 |
| Amplify DEV branch | PROVISIONED AND VERIFIED | <https://dev.d3i8hh32hc6gck.amplifyapp.com/>; Terraform-managed branch, manual deployment job `1` succeeded |
| Amplify source automation | BLOCKED | Manual ZIP deployment; GitHub auto-build is disabled |
| Amplify custom domain / Route 53 | NOT REQUIRED | No custom domain or hosted zone configured |
| Terraform dev state | PROVISIONED | S3 bucket `veroha-tfstate-807128273165-ap-south-1`, key `veroha/dev/terraform.tfstate` |
| Terraform application resources | BLOCKED | DEV foundation plan has 42 additions and no changes or deletions; apply is pending cost approval |
| Backend API / Docker / ECR / ECS / ALB | BLOCKED | Backend image built and tested locally; no image was pushed and no VEROHA ECS/RDS resources have been applied |
| Product catalog | BLOCKED | UI deployed to DEV without an API; catalog and migrations tested locally but not deployed as a working service |
| Guest cart | IMPLEMENTED LOCALLY | Default-disabled prototype; local browser-to-PostgreSQL journey passed with synthetic data; not deployed |
| Cognito / Razorpay / checkout | BLOCKED | Not implemented or provisioned |
| Existing `app-prod-pg` RDS | PROVISIONED (pre-existing) | Not modified or connected; ownership is unconfirmed |
| Existing `app-dev-ec2` | PROVISIONED (pre-existing) | Not modified |
| WAF / CloudTrail | BLOCKED | No VEROHA WAF or CloudTrail trail was verified |

## Amplify landing page

- App: `veroha-web` (`d3i8hh32hc6gck`) in `ap-south-1`, platform `WEB`.
- Branch: `main`, stage `PRODUCTION`, manual deployment job `1` succeeded.
- The site is a static-exported brand landing page, not an ecommerce storefront.
- The VEROHA logo at `/brand/veroha-logo.png` returned HTTP 200.
- Deployment is not connected to GitHub; later updates require a manual build and upload.
- No custom domain is configured. The Amplify default domain uses HTTPS.
- DEV is a separate `DEVELOPMENT` branch with automatic builds disabled.
  Its public static site contains the catalog UI but no API endpoint or
  product data; the catalog explicitly reports that it is not configured.
  `/products` and `/product?slug=...` served the correct static shells in
  DEV, including direct refresh; an unknown path ended in HTTP 404. The
  production `main` site was not redeployed.
- The owner subsequently selected the existing `main` URL as the sole URL
  for use. The DEV branch remains provisioned; deleting it requires approval.

## Terraform state

- Bucket versioning is enabled.
- Default server-side encryption is AES-256.
- S3 public access is blocked.
- Bucket policy denies non-TLS requests.
- State uses the native S3 lock file (`use_lockfile = true`).
- The dev backend configuration is local and ignored by Git.
- State was initialized and the zero-resource plan applied to establish the remote state object. This reported zero added, changed, or destroyed AWS resources.
- The Amplify DEV branch is managed separately at key
  `veroha/amplify-dev/terraform.tfstate`. Its plan created one branch, and a
  subsequent refresh plan reported no changes. The existing Amplify app and
  its production branch remain outside this Terraform root.

## Security and readiness

- AWS operations used the short-lived AWS CLI console-login session for the account root principal. The owner explicitly authorized temporary root use for the critical delivery; this is not an acceptable steady-state deployment identity. Replace it with a least-privilege role.
- No root access keys were created. AWS credentials and GitHub tokens were not committed.
- Existing RDS `app-prod-pg` remains private, encrypted, and deletion-protected. It has one-day backup retention, is not Multi-AZ, has no managed master secret reported, and was not accessed or changed.
- No database connection, product/catalog, customer authentication, cart, checkout, payment, order, or admin workflow is live.
- The current DEV infrastructure code intentionally starts ECS at desired count zero. An immutable image, reviewed plan, authorized short-lived AWS identity, and human-approved apply are required before any task can run. HTTP is used unless a validated ACM certificate ARN is supplied; WAF is not included in this DEV milestone.
- Guest-cart endpoints default to disabled and cannot be enabled in the
  production runtime. Distributed abuse controls, retention operations and a
  safer browser credential design must be reviewed before public use.
- Do not describe the VEROHA ecommerce platform as production-ready. Only the marketing landing page is publicly deployed.

## Verification commands

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` in `frontend/`: passed under Node 22.
- `npm run test:e2e` in `frontend/`: four desktop/mobile Playwright tests passed with a mocked local catalog API and test-only static server; this does not verify Amplify routing.
- GitHub Actions CI for commit `4650ac509c7391a4981ffa5e58b40b0abce26db0`: passed.
- Terraform `fmt -check`, `validate`, and three offline tests passed. The AWS-backed DEV plan proposed 42 additions, no changes and no deletions; it has not been applied.
- Backend catalog Docker build and local `/health` smoke test passed. Disposable PostgreSQL tests applied both migrations, exercised catalog queries and verified the non-empty-table migration guard.
- `curl` homepage and logo on the Amplify URL: HTTP 200 over HTTPS.
- DEV: deployment job succeeded; homepage, logo and product shells returned
  HTTP 200, and desktop/mobile Chromium verified navigation, direct detail
  query preservation and the unconfigured-catalog message.
- Guest cart: desktop/mobile Playwright tests used mocked synthetic responses;
  a separate local Chromium test exercised the real API and a disposable
  PostgreSQL database through add, refresh, quantity change and removal.
