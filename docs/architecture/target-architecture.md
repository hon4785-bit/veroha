# VEROHA Target Architecture

**Status:** Day 1 foundation; marketing landing page deployed
**Scope:** The static frontend landing page is live on Amplify. The API and ecommerce workflows are not deployed.

The repository contains frontend, backend, Terraform, and CI foundations. Current verified deployments and infrastructure are recorded in [Day 1 deployment status](../operations/day1-deployment-status.md). The target architecture below is not a statement that all target resources exist.

## Objective

Use the smallest architecture that supports the VEROHA storefront and admin operations securely:

- Customer: browse, search/discover, PDP, login/signup with mobile OTP, cart, address, checkout, Razorpay payment, confirmation and tracking.
- Admin: login with RBAC, catalog and variant/SKU management, media, pricing, inventory, offers/coupons, order operations and audit history.

## Locked baseline

- Region: `ap-south-1` (Mumbai).
- Frontend: Next.js with TypeScript, hosted by AWS Amplify Hosting and its managed CDN.
- Backend: NestJS with TypeScript, organized as a modular monolith.
- Database: PostgreSQL as the source of truth, on RDS in the target design.
- Backend entry point: Application Load Balancer to ECS Fargate tasks.
- Public backend edge: AWS WAF, subject to final placement and rules.
- Media: Amazon S3 with private-by-default access and controlled delivery.
- Identity: Amazon Cognito for customer authentication/OTP is the target candidate, subject to final OTP/SMS design.
- Container/build: Amazon ECR.
- Operations: CloudWatch, CloudTrail, AWS Secrets Manager and IAM least privilege.
- Payments: Razorpay. The backend is authoritative for prices and payable amounts; webhooks must be signature-verified and idempotent.
- Infrastructure: infrastructure-as-code and CI/CD before production deployment.

The target is a plan, not a statement that these resources have been provisioned.

## Logical topology

```mermaid
flowchart LR
  Browser[Customer or admin browser] --> Route53[Route 53]
  Route53 --> Amplify[AWS Amplify Hosting\nNext.js storefront]
  Browser --> PublicAPI[Public WAF/ALB API endpoint]
  PublicAPI --> ECS[ECS Fargate\nNestJS modular monolith]
  ECS --> RDS[(RDS PostgreSQL)]
  ECS --> S3[(S3 media)]
  ECS --> Cognito[Amazon Cognito]
  ECS --> Razorpay[Razorpay]
  ECS --> Secrets[Secrets Manager]
  ECS --> Observe[CloudWatch and CloudTrail]
```

## Bounded backend modules

Modules are process-local boundaries in one deployable monolith:

| Module | Responsibility |
|---|---|
| Auth/Profile | Customer sign-in/sign-up and authenticated profile operations |
| Users/Addresses | Customer identity attributes and saved addresses |
| Catalog | Products, variants, SKUs and catalog attributes |
| Search | Search indexing/read models or application search integration |
| Cart | Cart contents and ownership |
| Pricing | Server-authoritative price calculation |
| Coupons/Offers | Coupon and offer validation and application |
| Inventory | Stock records and reservation behavior |
| Checkout | Checkout orchestration and server-calculated totals |
| Orders | Order state and order operations |
| Payments | Razorpay payment lifecycle and verified webhook processing |
| Shipping | Shipping options, costs and address-related operations |
| Admin | RBAC-protected administrative operations |
| Audit | Immutable operational audit records |
| Notifications | Transactional notification integration |

Module communication should use explicit application interfaces or domain events inside the process. Direct cross-module database access is prohibited unless formally owned by a shared persistence layer; boundaries and data ownership remain unresolved until implementation design.

## AWS choices

### Baseline

- Primary AWS region is `ap-south-1` (Mumbai).
- Route 53 is the planned DNS layer.
- Amplify is the frontend host and managed CDN path.
- WAF is the public web protection layer at the planned edge.
- ALB is the single backend public entry point.
- ECS Fargate runs the modular monolith.
- RDS PostgreSQL is the transactional source of truth.
- S3 stores approved product/media assets.
- Cognito is the proposed customer identity implementation, subject to final OTP/SMS design.
- ECR stores backend container images.
- CloudWatch provides metrics, logs and alarms.
- CloudTrail provides AWS API audit records.
- Secrets Manager stores application and integration secrets.
- IAM enforces service and deployment least privilege.

### Explicitly deferred for v1

- API Gateway
- A separate CloudFront distribution for the Amplify-hosted frontend
- Redis/Valkey
- A customer-managed KMS key

Service-native or AWS-managed encryption remains appropriate; deferral does not mean encryption is disabled.

SQS and SES are not baseline dependencies. They may be introduced only for a concrete asynchronous or transactional-email requirement supported by an ADR.

## Scalability and deployment

- ECS service minimums, maximums and scaling metrics are unresolved and must be established through measured capacity testing.
- RDS engine size, Multi-AZ posture, backup retention and recovery objectives are unresolved.
- Deployment and rollback behavior must be implemented through CI/CD with health checks and post-deploy verification.
- Amplify and ECS deployments must not require direct production writes outside approval-gated release processes.

## Resilience boundaries

- PostgreSQL transaction boundaries protect pricing, inventory and order state where consistency requires it.
- External payment operations require bounded timeout, retry and reconciliation behavior.
- Payment webhook events require signature verification and idempotent event processing.
- RDS backup and restore procedures are required but not yet implemented or verified.
- S3 lifecycle, retention and media deletion policies are unresolved.

## Unresolved decisions

- AWS account structure and environment separation.
- Cognito versus a vendor-supported OTP design.
- Exact RDS engine configuration, sizing, backup retention and availability posture.
- ECS task sizing and autoscaling thresholds.
- WAF rule set and bot/rate-limit configuration.
- S3 delivery model and media authorization.
- Search implementation.
- Notification channels and delivery requirements.
- Inventory reservation duration and oversell policy.
- Tax, shipping and refund policy inputs.
- Domain names, DNS cutover and certificate ownership.
