# VEROHA Non-Functional Requirements

**Status:** Day 1 baseline; targets marked unresolved until capacity, traffic and operational measurements exist.

## Planning assumptions

- Target launch: December 5, 2026.
- AWS primary region: `ap-south-1` (Mumbai).
- Planning assumption: approximately 50,000 monthly visits/hits with marketing ramp-up.
- Monthly hits are not an input for ECS sizing or SLO calculation until request volume, concurrency and peak traffic are measured.

## Availability

- Public storefront and checkout should be treated as production-critical.
- Target availability percentage: **Unresolved**.
- RTO: **Unresolved**.
- RPO: **Unresolved**.
- RDS backup cadence, retention and restore testing: **Unresolved**.
- ECS desired task count and Multi-AZ posture: **Unresolved**.

## Latency

- Storefront page and API latency targets: **Unresolved**.
- Payment-provider timeout and user-facing response behavior: **Unresolved**.
- Database query thresholds: **Unresolved**.
- Search latency target: **Unresolved**.
- The implementation must measure p50/p95/p99 before enforcing production thresholds.

## Scalability

- ECS scaling metrics and limits: **Unresolved**.
- RDS connection limits and pool sizing: **Unresolved**.
- Burst/concurrency assumptions: **Unresolved**.
- Initial instance/task sizing must come from load testing, not the monthly hit estimate alone.
- Redis/Valkey remains deferred unless profiling demonstrates a concrete need.

## Security

- TLS for public traffic.
- WAF protection for public HTTP entry points.
- Least-privilege IAM for users, applications and deployment roles.
- Secrets in Secrets Manager or equivalent secret storage, never source control.
- Private access for RDS.
- Private-by-default S3 policies and controlled media access.
- Verified Razorpay webhooks and idempotent payment event processing.
- Admin mutations require authenticated, authorized and auditable operations.
- Dependency, container image and infrastructure security checks in CI/CD.
- Security test scope and sign-off criteria: **Unresolved**.

## Integrity

- PostgreSQL is the source of truth.
- Money must use a safe representation; floating-point monetary persistence is prohibited.
- The server is authoritative for prices, discounts, tax, shipping and payable amount.
- Cart, inventory and order mutations must use appropriate database transactions and concurrency controls.
- Payment and order operations must support idempotency.
- Audit history must record material administrative mutations.
- Audit storage immutability and retention: **Unresolved**.

## Observability

- Structured application logs, metrics and correlation IDs are required.
- CloudWatch is the planned metrics and logs platform.
- CloudTrail is the planned AWS API audit source.
- Required dashboards: **Unresolved**.
- Alert recipients and escalation paths: **Unresolved**.
- Log retention and PII redaction: **Unresolved**.
- Payment webhook failure, checkout, order and inventory alarm thresholds: **Unresolved**.

## Recovery and rollback

- ECS deployment rollback must be tested.
- Amplify frontend rollback capability must be validated.
- Database migrations require backward-compatible or explicitly approved recovery plans.
- RDS restore procedure must be tested before production.
- Razorpay reconciliation procedure must be defined for provider delays or outages.
- Human approval is required for production-impacting operations.

## Performance testing

Before production:

- Establish representative browse, PDP, cart, checkout and admin workloads.
- Test mobile and desktop browser behavior.
- Test Razorpay sandbox and webhook handling.
- Run database migration and rollback simulations.
- Run load testing against the target capacity configuration.
- Record p50/p95/p99 latency, errors and saturation.
- Validate autoscaling behavior if enabled.

Exact target throughput, budgets and acceptance thresholds are unresolved.

## Cost

- Cost model, budget, ownership and alerts: **Unresolved**.
- Fargate task count and RDS sizing must be cost-reviewed against measured load.
- S3 storage lifecycle and data transfer assumptions: **Unresolved**.
- Cognito, CloudWatch, data-transfer and Razorpay fee assumptions: **Unresolved**.

## Accessibility and UX

- Semantic HTML and keyboard navigation.
- Visible focus states and 44px minimum touch targets.
- Text contrast and reduced-motion support.
- Automated and manual accessibility scope: **Unresolved**.

## Compliance and retention

- Data classification and retention requirements: **Unresolved**.
- PII handling and deletion procedures: **Unresolved**.
- Cookie and analytics requirements: **Unresolved**.
- Applicable legal, tax and consumer-commerce obligations require human/legal review.
