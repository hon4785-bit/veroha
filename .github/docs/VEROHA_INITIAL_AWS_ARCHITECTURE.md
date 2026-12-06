# VEROHA Initial AWS Architecture

## 1. Design objective
Launch a secure, observable, cost-conscious ecommerce platform without unnecessary service complexity.

## 2. Customer path

Internet
  |
Route 53
  |
Amplify Hosting
  |-- Next.js storefront
  |-- managed global CDN
  |
WAF
  |
ALB
  |
ECS Fargate
  |
NestJS modular monolith
  |
RDS PostgreSQL

Supporting:
S3 -> product/media assets
Cognito -> customer identity/OTP
ECR -> backend images
CloudWatch -> metrics/logs/alarms
CloudTrail -> AWS audit
Secrets Manager -> secrets
IAM -> least privilege
Razorpay -> payment gateway

## 3. Why no API Gateway
The backend is a single modular monolith behind an ALB. API Gateway would add another public API layer without a demonstrated v1 requirement. Revisit if future requirements need API-product management, advanced gateway policies, multiple backend integrations or a different API exposure model.

## 4. Why no separate CloudFront
Amplify Hosting provides managed CDN capabilities for the frontend. A second CloudFront distribution would duplicate the edge/CDN layer. Revisit only for a concrete requirement not satisfied by Amplify.

For the later request for an AWS-provided API hostname without a custom domain,
see the [DEV API edge assessment](../../docs/architecture/adr/0004-dev-api-cloudfront-vpc-origin.md).
It compares API Gateway, CloudFront VPC origins and a direct ALB; none is
approved or verified as an end-to-end TLS solution for customer traffic.

## 5. Why no Redis initially
50,000 monthly visits does not by itself prove a Redis requirement. Start with PostgreSQL, application caching where safe, Amplify/CDN caching and ECS scaling. Add Valkey/Redis only after profiling demonstrates a hot-read/session/rate-limit/cache requirement.

## 6. Why no customer-managed KMS initially
Use AWS-managed/service-native encryption. Customer-managed KMS is valuable for certain compliance, cross-account, custom key-policy or separation-of-duties scenarios, but it adds operational responsibility. Add it only if a documented requirement demands it.

## 7. Fargate scaling
Use ECS Service Auto Scaling with CloudWatch metrics and health checks. Establish minimum/maximum task counts based on measured load, not guesses.

## 8. Security
WAF, least-privilege IAM, Secrets Manager, private RDS networking, secure S3 policies, TLS, dependency/container scanning, audit logging and production approval gates.

## 9. Resilience
RDS backups, ECS health checks, deployment rollback, external payment timeout/retry strategy, idempotent order/payment operations and monitored alarms.

## 10. Future expansion
Possible future additions:
- Redis/Valkey
- SQS
- SES
- API Gateway
- customer-managed KMS
- dedicated search service
- service decomposition

Each addition requires an ADR based on a concrete requirement.
