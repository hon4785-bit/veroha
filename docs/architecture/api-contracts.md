# VEROHA API Contract Boundaries

**Status:** Boundary plan; the Phase A public catalog and guest cart routes below are implemented.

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

## Guest cart foundation

**Disabled by default:** every `/v1/cart` route, including preflight, returns
503 with the standard safe error envelope and `Cache-Control: no-store`; no
cart CORS headers are sent. The server-side `ENABLE_GUEST_CART` accepts only
the exact strings `true` or `false` (unset means false). `true` is currently
rejected at startup when `NODE_ENV=production`; it is for isolated local
development and testing only. Do not expose a non-production instance with
the flag enabled. Production enablement requires verified distributed abuse
controls, monitoring and a separately reviewed change to this restriction.

Only guest carts are implemented. Each cart is owned by possession of a
server-generated 256-bit bearer secret; there is no customer identity, account
linking, merge or recovery. A lost or stolen token means loss of access or
compromise of the cart. Treat it as a credential: transmit only over HTTPS,
never put it in URLs or logs, and protect it from browser script exposure.
The database stores only its SHA-256 hash. Cart credentials must not be sent to
analytics or third parties. Cross-origin cart access is disabled by default.
`CART_CORS_ORIGINS` may explicitly list up to 20 comma-separated exact,
canonical trusted origins (no wildcard, paths or credentials). HTTPS is required;
HTTP loopback origins are permitted only outside production. Only cart root
GET/POST and item PUT/DELETE routes receive matching-origin CORS headers.
Preflight permits only `Authorization` and `Content-Type`, with no cookie
credentials. Untrusted origins receive no allow-origin header; CORS is not
authentication or an abuse control. Secure client token storage remains
necessary. Catalog GET CORS is unchanged. Cart responses, including errors,
are `Cache-Control: no-store`.

- `POST /v1/cart`: creates an empty cart; 201 `{ token, expiresAt }`. The
  token is a 43-character base64url secret. `expiresAt` is an ISO timestamp,
  fixed at creation to 30 days; use `Authorization: Bearer <token>` on every
  subsequent request. Expiration does not slide. Missing, malformed, unknown
  or expired credentials return 401 with the standard safe error envelope.
- `GET /v1/cart`: 200 cart snapshot.
- `PUT /v1/cart/items/:slug`: body `{ "quantity": integer }`, 1–99;
  adds a product or sets its absolute quantity (not an increment). Slug uses
  the catalog slug rules. Other body fields, including prices, are rejected
  with 400. A missing product returns 404; inactive products, insufficient
  stock or adding a 51st distinct product return 409. Repeating a set has the
  same effect, subject to current catalog availability.
- `DELETE /v1/cart/items/:slug`: removes the product; 200 cart snapshot,
  including when the item was absent. Slug validation still applies.

The snapshot is `{ items, subtotalPaise, discountPaise,
merchandiseTotalPaise, allItemsAvailable }`. Each item is `{ slug, sku, name,
quantity, unitPricePaise, lineSubtotalPaise, availability }`, ordered by slug.
Availability is `available`, `inactive`, or `insufficient_stock`. Inactive or
out-of-stock items remain visible and removable. Current catalog prices are
used on each response; subtotal includes all lines, including unavailable
ones. `discountPaise` is always zero (placeholder, no coupon support);
`merchandiseTotalPaise` is subtotal less that discount, **not** a payable
amount. Tax, shipping and checkout pricing are not implemented. Empty carts
have `allItemsAvailable: true`; this does not imply checkout eligibility.

Cart writes are serialized per cart; item changes validate current stock and
active status while holding a product row lock. Reads reflect catalog data
observed during the request, not a guaranteed cross-product atomic snapshot.
Inventory is not reserved; price, active status and stock
can change immediately after any response. Checkout must independently
revalidate and calculate authoritative totals. Catalog has one SKU per
product, not variants.

The additive `20261201010000_guest_cart` migration creates empty cart tables,
foreign keys and quantity constraints; it does not modify existing products.
Products referenced by carts cannot be deleted until those items are removed.
Expired carts are inaccessible but are not automatically purged. An
operator-run, bounded, dry-run-by-default cleanup command is documented in the
backend README; production deletion requires human approval. Apply/roll back
only through reviewed database procedures; rollback can destroy cart data.
**Production exposure is blocked** until distributed rate limiting and WAF
abuse controls for cart creation and credential attempts are designed,
deployed and verified, and cleanup, monitoring and capacity management are
operational. Cleanup alone cannot prevent storage exhaustion. No in-process
limit is a substitute for distributed abuse controls.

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
