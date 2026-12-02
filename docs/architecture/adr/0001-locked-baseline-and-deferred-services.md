# ADR 0001: Locked Baseline and Deferred Services

- **Status:** Accepted
- **Date:** 2026-11-28
- **Scope:** Initial architecture before implementation or provisioning

## Context

VEROHA requires a secure and cost-conscious initial ecommerce platform for storefront and admin workflows. The repository has not yet implemented application code or provisioned infrastructure. The documented launch target and traffic assumption do not demonstrate a need for additional distribution or caching layers.

## Decision

Adopt the following baseline:

- Primary AWS region: `ap-south-1` (Mumbai).
- Next.js and TypeScript for the frontend.
- AWS Amplify Hosting for the frontend and its managed CDN.
- NestJS and TypeScript for a modular monolith backend.
- ECS Fargate behind an Application Load Balancer.
- AWS WAF at the planned public HTTP boundary.
- RDS PostgreSQL as the transactional source of truth.
- S3 for product/media assets.
- Amazon Cognito as the proposed customer identity mechanism, subject to final OTP/SMS design.
- ECR, CloudWatch, CloudTrail, Secrets Manager and IAM.
- Razorpay for payments.
- Infrastructure-as-code and approval-gated CI/CD.
- PostgreSQL rather than floating-point monetary storage.
- Server-authoritative checkout and pricing calculations.

Do not represent decisions or planned resources as provisioned without
read-only verification of the deployed state.

## Deferred services

The following remain deferred for v1:

- API Gateway
- A separate CloudFront distribution for the Amplify-hosted frontend
- Redis/Valkey
- Customer-managed KMS
- SQS
- SES

Service-native and AWS-managed encryption remain in scope.

## Rationale

- The backend is a single deployable modular monolith; API Gateway adds another public API layer without a demonstrated v1 requirement.
- Amplify supplies the managed frontend CDN path; an additional CloudFront distribution would duplicate it.
- Approximately 50,000 monthly visits is not, by itself, evidence for a cache or distributed state layer.
- A customer-managed KMS key adds key-policy and operational responsibilities; it is not required by the baseline.
- SQS and SES must follow actual asynchronous workflows or transactional-email requirements.

## Consequences

- Implementation and provisioned infrastructure must use a monolith with explicit module boundaries.
- Deployment and database operations must meet the recovery and observability requirements documented in the target architecture and NFR.
- Future service introductions require a new ADR supported by a concrete requirement or measured evidence.
- Capacity assumptions remain unresolved and must be validated by load testing.

## Reconsideration triggers

Revisit a deferred service when a documented requirement or evidence exists, for example:

- API Gateway: a concrete gateway-product, policy or multi-integration need.
- Separate CloudFront: Amplify does not meet a measured requirement.
- Redis/Valkey: profiling shows a hot-cache, session, rate-limit or latency requirement that PostgreSQL/application caching cannot meet safely.
- Customer-managed KMS: compliance, cross-account, key-policy or separation-of-duties requirement.
- SQS: a durable asynchronous workflow with retry/durability needs.
- SES: an approved transactional email requirement.

## Alternatives rejected

- Microservices at v1: rejected because there is no demonstrated scaling or team boundary that justifies distributed systems complexity.
- Separate CloudFront distribution: rejected as redundant to Amplify for the baseline.
- API Gateway: rejected because ALB is sufficient for the single backend at this stage.
- Redis at v1: rejected without measured demand.
- Customer-managed KMS at v1: rejected because it is not required by the baseline and adds operational responsibility.
