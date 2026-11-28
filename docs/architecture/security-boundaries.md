# VEROHA Security Boundaries

**Status:** Day 1 threat-modeling boundary document; controls are target requirements, not evidence of provisioning or implementation.

## Trust boundaries

- **AWS region:** `ap-south-1` (Mumbai) is locked for the target baseline.
1. **Public internet**
   - Includes browser, mobile browser and automated clients.
   - Untrusted input; no authorization or payment truth.
2. **Route 53 and Amplify**
   - Planned DNS and frontend/CDN boundary.
   - Amplify-managed controls and domain/TLS configuration remain unresolved.
3. **Public backend edge**
   - WAF and ALB.
   - WAF policies, IP/rate limits and TLS settings are unresolved.
4. **Application boundary**
   - ECS-hosted NestJS modular monolith.
   - Enforces authentication, RBAC and server-authoritative commerce rules.
5. **Data boundary**
   - RDS PostgreSQL and S3.
   - RDS network placement and S3 policies are unresolved.
6. **Identity boundary**
   - Cognito is proposed for customer identity/OTP, subject to final design.
7. **Payment boundary**
   - Razorpay is an external payment provider.
   - Webhook authenticity and replay protection are mandatory.
8. **AWS control plane**
   - IAM, Secrets Manager, CloudTrail and deployment identities.
   - Account and role topology are unresolved.

## Authentication

- Customer authentication approach: Amazon Cognito is the target candidate.
- Mobile OTP final design and provider/SMS configuration are unresolved.
- Admin authentication implementation and RBAC model are unresolved.
- Every privileged route requires server-side authorization.
- Sessions/tokens must expire and be revocable according to a finalized policy.

## Authorization

- Admin operations require least-privilege RBAC.
- Customer operations require object-level ownership checks.
- Authorization decisions must not rely solely on frontend state.
- Sensitive role membership and permission changes require audit records.
- Permission catalog and separation of duties: **Unresolved**.

## Secrets

- No secrets in source control or agent prompts.
- AWS Secrets Manager is the planned secret store.
- Production credentials require human approval and separate release controls.
- Use separate secrets and identities per environment.
- Secret rotation owners and schedules: **Unresolved**.
- Restrict access to applications and operators by least-privilege IAM.

## Network and infrastructure

- RDS must not be exposed publicly in the target design.
- ECS tasks and RDS should use private networking as defined during provisioning.
- ALB is the backend public entry point.
- Public API Gateway is not in the baseline.
- Security group, subnet, NAT and egress decisions are unresolved.
- S3 buckets are private by default; public access block and signed delivery must be reviewed.
- DNS and TLS certificate ownership: **Unresolved**.

## Payment security

- Accept no client-provided payable amount as authoritative.
- Verify Razorpay webhook signatures using approved provider mechanisms.
- Use idempotency records for payment events and order transitions.
- Protect webhook endpoints against replay and duplicate delivery.
- Reconcile provider state with local order state.
- Razorpay secrets must never appear in logs or source control.
- Refund and failure authorization policies: **Unresolved**.

## Data protection

- PostgreSQL contains the transactional source of truth.
- Use AWS-managed or service-native encryption in the target baseline.
- Customer-managed KMS is deferred; it may be reconsidered only with a documented requirement.
- PII classification, redaction and retention: **Unresolved**.
- Never use production customer data in tests.
- API and application logs must not record OTPs, passwords, tokens or full payment secrets.

## Media security

- Validate file type, size and destination at upload.
- Generate server-controlled object keys.
- Prevent object overwrite and unauthorized deletion.
- Malware scanning for uploads: **Unresolved**.
- CDN delivery and signed URL policy: **Unresolved**.

## Audit logging

- Record material admin mutations and payment/order state changes.
- Include actor, action, affected object and timestamp without excessive sensitive data.
- CloudTrail records AWS API activity.
- Application audit retention and tamper-evidence: **Unresolved**.
- Alerting for suspicious admin or payment activity: **Unresolved**.

## CI/CD and supply chain

- Enforce lint, typecheck, tests, build, security checks and image scanning.
- Deployment requires image and infrastructure validation.
- Separate build and deployment identities.
- Production deployment and secret configuration require human approval.
- Branch protection and required checks: **Unresolved**.
- Container signing: **Unresolved**.

## Abuse and availability protections

- WAF rules and managed rule selection: **Unresolved**.
- OTP request abuse controls: **Unresolved**.
- Login, cart, coupon and checkout rate limits: **Unresolved**.
- Bot management: **Unresolved**.

## Required validation

Before production, validate:

- Authentication and authorization, including object-level access.
- Injection resistance and input validation.
- Upload controls.
- Razorpay webhook signature, replay and idempotency behavior.
- WAF behavior and TLS configuration.
- Secret access and logging redaction.
- Admin mutation audit trails.
- Dependency and container image scanning.
- RDS and S3 network/access configuration.
- Deployment rollback and production approval controls.
