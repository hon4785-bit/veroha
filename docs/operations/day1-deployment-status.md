# VEROHA Day 1 deployment status

**Verified:** 2026-11-29
**Scope:** Public marketing landing page and development Terraform state only.

## Status

| Component | Status | Verified details |
|---|---|---|
| GitHub repository | PROVISIONED | [hon4785-bit/veroha](https://github.com/hon4785-bit/veroha), branch `main` |
| GitHub Actions CI | PROVISIONED | Active; commit `4650ac509c7391a4981ffa5e58b40b0abce26db0` passed |
| Amplify landing page | DEPLOYED | <https://main.d3i8hh32hc6gck.amplifyapp.com/>; HTTPS homepage and logo returned HTTP 200 |
| Amplify source automation | BLOCKED | Manual ZIP deployment; GitHub auto-build is disabled |
| Amplify custom domain / Route 53 | NOT REQUIRED | No custom domain or hosted zone configured |
| Terraform dev state | PROVISIONED | S3 bucket `veroha-tfstate-807128273165-ap-south-1`, key `veroha/dev/terraform.tfstate` |
| Terraform application resources | TERRAFORM ONLY | No AWS resource blocks exist; dev plan has zero changes |
| Backend API / Docker / ECR / ECS / ALB | BLOCKED | Docker unavailable; app requires `DATABASE_URL`; no VEROHA database secret or ECS resources |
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

## Terraform state

- Bucket versioning is enabled.
- Default server-side encryption is AES-256.
- S3 public access is blocked.
- Bucket policy denies non-TLS requests.
- State uses the native S3 lock file (`use_lockfile = true`).
- The dev backend configuration is local and ignored by Git.
- State was initialized and the zero-resource plan applied to establish the remote state object. This reported zero added, changed, or destroyed AWS resources.

## Security and readiness

- AWS operations used the short-lived AWS CLI console-login session for the account root principal. This is not an acceptable steady-state deployment identity; replace it with a least-privilege IAM Identity Center role before provisioning application infrastructure.
- No root access keys were created. AWS credentials and GitHub tokens were not committed.
- Existing RDS `app-prod-pg` remains private, encrypted, and deletion-protected. It has one-day backup retention, is not Multi-AZ, has no managed master secret reported, and was not accessed or changed.
- No database connection, product/catalog, customer authentication, cart, checkout, payment, order, or admin workflow is live.
- Do not describe the VEROHA ecommerce platform as production-ready. Only the marketing landing page is publicly deployed.

## Verification commands

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` in `frontend/`: passed under Node 22.
- GitHub Actions CI for commit `4650ac509c7391a4981ffa5e58b40b0abce26db0`: passed.
- Terraform `fmt -check`, `validate`, and dev `plan`: passed; plan contained no resource changes.
- `curl` homepage and logo on the Amplify URL: HTTP 200 over HTTPS.
