# VEROHA API Contract Boundaries

**Status:** Day 1 contract boundary plan; endpoint and schema details are not yet implemented.

## Transport boundary

- Target deployment region: `ap-south-1` (Mumbai).
- The browser frontend calls a versioned HTTPS API through the backend Application Load Balancer.
- The backend is one NestJS modular monolith exposing module-owned routes.
- The ALB is the backend entry point.
- Route 53, Amplify and ALB hostnames, domains and certificate details are unresolved.
- Public API documentation, authentication scheme and error format must be finalized during implementation.

## Module API ownership

| Module | API responsibility |
|---|---|
| Auth/Profile | OTP/session initiation and profile operations |
| Users/Addresses | Address CRUD and customer profile data |
| Catalog | Product and variant read APIs |
| Search | Search/discovery APIs |
| Cart | Cart read and mutation |
| Pricing | Internal price calculation; no client-authoritative prices |
| Coupons/Offers | Offer validation and cart/checkout application |
| Inventory | Internal reservations and stock queries |
| Checkout | Server-calculated checkout preview and order creation |
| Orders | Customer order history and authorized order operations |
| Payments | Razorpay order creation, webhook intake and payment state |
| Shipping | Shipping method and cost calculation |
| Admin | RBAC-protected catalog, inventory, pricing, offer and order APIs |
| Audit | Internal audit read/write APIs |
| Notifications | Internal notification scheduling or dispatch |

No endpoint paths or request/response schemas should be inferred as implemented.

## Contract principles

- Use REST-style resource conventions or document a changed convention in an ADR.
- Use stable versioning for public or external contracts.
- Validate all request parameters and bodies at the backend boundary.
- Return consistent, non-sensitive error envelopes.
- Never accept payable amount, tax, shipping, discount or inventory state as authoritative client input.
- Use server-generated identifiers and enforce authorization on object access.
- Use idempotency keys for checkout and payment-sensitive operations where duplication can create duplicate effects.
- Enforce pagination, sorting and filtering limits for collection APIs.
- Add cache headers only after considering PII, authorization and inventory correctness.

## Internal module boundaries

- Communication is in-process through typed application services or domain events.
- Modules must not expose database entities or tables across module boundaries.
- Shared domain concepts require explicit contracts.
- Transactions spanning modules must be deliberate and use PostgreSQL transaction boundaries.
- Module integration contracts require tests.

## External integrations

### Razorpay

- Server creates or obtains payment instructions using server-authoritative values.
- Signed/verified webhook payloads update payment state.
- Webhooks are idempotent and must tolerate retries and out-of-order delivery.
- Provider timeouts and reconciliation behavior are unresolved.
- Payment secrets and credentials belong in secret management, never source code.

### Amazon Cognito

- Cognito is the proposed customer identity provider.
- Final OTP/SMS design, tenant configuration and MFA requirements are unresolved.
- Backend authorization must not trust client-provided identity claims without verification.

### S3

- Upload authorization, object keys, content types, size limits and malware scanning are unresolved.
- Private media delivery and public delivery rules require separate design.

### SQS and SES

- No integration contract is baseline-defined.
- SQS may be added only for a demonstrated asynchronous workflow.
- SES may be added only if an approved transactional email need exists.

## API non-functional contract

- Authentication and authorization requirements are unresolved per endpoint until route specifications exist.
- Rate limits and abuse controls are unresolved.
- Timeout budgets: **Unresolved**.
- Pagination defaults and maximums: **Unresolved**.
- API versioning format: **Unresolved**.
- OpenAPI generation and publication: **Unresolved**.
- Error code registry: **Unresolved**.

## Change control

Material contract changes require:

1. An updated contract document or OpenAPI specification.
2. Compatibility review for the Next.js frontend and external integrations.
3. Tests for success, validation failure, authorization and idempotency behavior.
4. Independent review for checkout, payment or security impact.
