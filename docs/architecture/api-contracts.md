# VEROHA API Contract Boundaries

**Status:** Boundary plan; the Phase A public catalog routes below are implemented.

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

Other endpoint paths or request/response schemas should not be inferred as implemented.

## Phase A public catalog

- `GET /v1/products`: optional `search` (name substring, up to 120 characters),
  `category` (exact match, up to 100 characters), `sort` (`newest`, `name-asc`,
  `price-asc`, `price-desc`), `page` (1–1,000,000) and `pageSize` (1–100).
  Search and category matching are case-insensitive. Defaults are `newest`,
  page 1 and pageSize 20. Unknown or invalid parameters return 400.
- Response: `{ items: Product[], page, pageSize, total }`.
- `GET /v1/products/:slug`: active product or 404. Slugs are lower-case ASCII
  alphanumerics separated by single hyphens, at most 120 characters; invalid
  slugs return 400.
- `Product`: `{ slug, name, sku, shortDescription, description, category,
  pricePaise, mrpPaise, discountPaise, discountPercent, fragranceDetails,
  topNotes, heartNotes, baseNotes, inventoryQuantity, inStock, updatedAt,
  images }`. Each current product has one unique SKU; variants are not modeled.
  Notes are arrays of strings and fragrance details may be null. Images are
  ordered `{ url, alt }` objects.
- Prices are PostgreSQL signed integers in paise: `0 <= pricePaise <= mrpPaise`
  and `mrpPaise > 0`, with a maximum of 2,147,483,647 paise. The server derives
  `discountPaise = mrpPaise - pricePaise` and `discountPercent` as the whole
  percentage rounded down. These are display values, not a payable total.
- `inventoryQuantity` is a non-negative integer publicly exposed as a snapshot;
  `inStock` means it is greater than zero, not that inventory is reserved.
  An active product can be out of stock. `updatedAt` is an ISO timestamp:
  Prisma updates it on product writes; direct SQL and image-only changes do not
  automatically update it.
- Only active products are returned. The public GET routes allow cross-origin
  requests without credentials; no global CORS policy is enabled. Responses
  specify `Cache-Control: no-store` for price and inventory freshness.

The migration `backend/prisma/migrations/20261130180000_catalog` creates empty
catalog tables and constraints; it contains no product seed. The additive
`20261201000000_catalog_details` migration requires an empty products table
and stops before alteration if rows exist; an approved data migration with
verified SKUs and prices is required otherwise. It does not invent or delete
existing catalog data. Apply migrations
only through the approved deployment process after database backup and review.
Rollback requires a separately reviewed migration and may destroy catalog data;
do not drop tables in a live environment without human approval. Media
publication and catalog administration remain out of scope.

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
