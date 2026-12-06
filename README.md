# VEROHA

VEROHA is an Indian luxury fragrance brand rooted in Kannauj and shaped by French perfumery expertise. This repository is the foundation for its storefront and commerce platform.

## Architecture

- Frontend: Next.js + TypeScript, hosted on AWS Amplify
- Backend: NestJS + TypeScript modular monolith, prepared for ECS Fargate
- Database: PostgreSQL via Prisma, intended for Amazon RDS
- AWS region: `ap-south-1` (Mumbai)
- Payments: Razorpay

The v1 architecture intentionally defers API Gateway, a separate CloudFront distribution for Amplify, Redis/Valkey, and customer-managed KMS unless an approved architecture decision identifies a concrete need.

## Repository status

The [Amplify marketing site](https://main.d3i8hh32hc6gck.amplifyapp.com/)
is live. The DEV backend foundation and private database are provisioned, but
the ECS service is stopped and no live catalog or cart API is connected.
A Cognito access-token verification foundation exists, but customer login/OTP,
checkout, payments and admin workflows are not implemented.
See the [deployment status](./docs/operations/day1-deployment-status.md) and
[security review](./SECURITY-REVIEW.md) for verified evidence and blockers.
DEV CloudWatch alarms exist but have no operator notification destination.
Never commit credentials or production data.

A separate [migration artifact](./backend/MIGRATION-ARTIFACT.md) has been
tested locally; it is not approved or verified against DEV RDS.

## Launch checklist

- [ ] Review and approve the scanned backend image and deployment controls.
- [ ] Provision least-privilege DEV database roles and secrets; verify RDS TLS,
  connectivity and controlled migrations from the intended environment.
- [ ] Establish and verify a secure AWS-provided HTTPS API endpoint.
- [ ] Deploy and verify ECS task health, ALB targets, API and operational logs.
- [ ] Connect Amplify to the real API and verify the customer journey using
  approved catalog data; do not treat synthetic tests as launch evidence.
- [ ] Implement and verify customer authentication, address, checkout, orders,
  payment verification, and authorized admin operations.
- [ ] Review cart abuse controls, WAF, alert delivery, audit logging, rollback
  and production deployment approvals.

## Custom agents

This repository includes VEROHA-specific Copilot custom agents, skills, workflow guidance, architecture, and brand context under `.github/`. Open Copilot Chat and select **VEROHA SBLC Orchestrator** to coordinate multi-step work.

## Getting started

Use Node.js 22 for both applications. With `nvm`, run `nvm use` from the
repository root; the version is recorded in [.nvmrc](./.nvmrc).

### Storefront

```sh
cd frontend
npm ci
npm run dev
```

### Backend

```sh
cd backend
npm ci
cp .env.example .env
# Set DATABASE_URL to a local, non-production PostgreSQL instance.
npm run prisma:generate
npm run start:dev
```

See each app's README for validation and test commands. Never place production credentials in local files or source control.

The supplied, unmodified VEROHA logo is stored at `frontend/public/brand/veroha-logo.png` and is served at `/brand/veroha-logo.png`.

## Custom agent workflow

The repository includes VEROHA-specific custom agents, skills, workflow guidance, architecture, and brand context under `.github/`. Do not rename the `.github` directory.

Select **VEROHA SBLC Orchestrator** in Copilot Chat and start with:

> Initialize VEROHA. Inspect the repository, identify the current implementation state, read the architecture and brand context, and create the first delivery plan. Do not make production changes.

## Initial AWS architecture
Route 53 -> Amplify Hosting (managed frontend/CDN)
Public API -> WAF -> ALB -> ECS Fargate -> RDS PostgreSQL
S3 for media
Cognito for customer authentication
ECR for containers
CloudWatch/CloudTrail for observability/audit
Secrets Manager for secrets
IAM for least privilege
Razorpay for payments

Deferred in v1:
API Gateway
separate CloudFront distribution for Amplify frontend
Redis/Valkey
customer-managed KMS key

## Important
The agents are intentionally designed to collaborate through dependency-aware loops and parallel work, but production-changing actions remain approval-gated.

## GitHub repository settings

After creating or connecting the GitHub remote:

- Protect `main`: require pull requests, required CI checks, resolved review conversations, and up-to-date branches.
- Disable force pushes and branch deletion on `main`.
- Require at least one reviewer for production-impacting changes.
- Enable secret scanning and push protection where available.
- Keep production deployment behind a GitHub Environment with required reviewers; do not store long-lived AWS keys in repository secrets.

These settings are recommendations only; no GitHub remote is configured in this local checkout.
