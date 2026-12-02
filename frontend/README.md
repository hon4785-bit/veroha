# VEROHA frontend

Static Next.js App Router export. The landing page does not require an API; the catalog loads public data in the browser.

Requires Node.js 22. From the repository root, run `nvm use` to select the
version pinned by `.nvmrc`, then from this directory:

```sh
npm ci
npm run dev
npm run lint
npm run typecheck
npm test
npm run build
```

For the catalog, set `NEXT_PUBLIC_API_BASE_URL` **at build time**, for example
`NEXT_PUBLIC_API_BASE_URL=https://api.example.com npm run build`. It is public
configuration embedded in JavaScript, not a secret. Use the public API origin
or an approved path prefix, without a trailing `/v1`, query, fragment or
credentials. HTTPS is required except for local HTTP on localhost, 127.0.0.1
or ::1. A local API could use `http://localhost:3001`. Rebuild and redeploy
when the URL changes. Missing/invalid configuration and network failures show
safe messages; no catalog data is bundled as a fallback.
The homepage shows the catalog link only when a valid API base is configured
at build time. Configuration alone does not prove that the API is healthy.

The browser calls `GET /v1/products` and `GET /v1/products/:slug` on that base.
Category is a free-text filter because the agreed contract has no category-list
endpoint. Pagination, sort and filters are reflected in the `/products` query
string. Product links use `/products/<slug>`; existing `/product?slug=...`
links remain supported. The pathname takes precedence over any `slug` query
parameter on a path URL. Relative
image URLs are resolved against the configured API base; use publicly
reachable HTTPS images on an HTTPS site.

### Hosting requirements for product paths

Static export cannot pre-render unknown slugs. Configure an Amplify Hosting
**200 rewrite**, before any broader matching rule, with:

| Source (Amplify regex syntax) | Target | Status |
| --- | --- | --- |
| `</^\/products\/[a-z0-9]+(-[a-z0-9]+)*\/?$/>` | `/product.html` | `200` (rewrite) |

This is a proposed hosting change, **not applied or verified on Amplify**.
It matches one lowercase slug segment, with an optional trailing slash; it
does not match `/products`, nested paths, or unrelated routes. Do not add a
broad 404-to-product or SPA catch-all. Keep existing clean-URL handling for
`/products`, `/product`, and `/cart`, and preserve the incoming query string
without redirecting the browser. Confirm Amplify accepts the rule and, on
each deployment target, test direct visits and refreshes of both detail URL
forms with query parameters, the listing, and unrelated 404s. The local test
server only simulates the proposed rule. An unknown but syntactically valid
slug gets HTTP 200 from the shared shell and then a client-side not-found
message after the API returns 404; it is not an HTTP 404 page.

On the previously manually deployed Amplify DEV branch, direct visits and
refreshes of `/products` and `/product?slug=...` served the expected shells,
while an unknown route returned 404 after redirect. This did not test the new
rewrite. No API was configured there.

Deploy the contents of `out/` to a static host that serves `/products` and
`/product` as their exported HTML files, rewrites product paths to
`/product.html`, and preserves query strings, including
on direct visits and refreshes. Configure appropriate clean-URL handling for
the host; `next start` is not a static-export server. The API and images must
be reachable by the visitor, not just by the build server. The backend permits
cross-origin, credential-free GET requests to its two public catalog routes.
Any intervening proxy or WAF must preserve the CORS response header. Same-origin
hosting via an existing approved proxy is another option.

## Experimental guest cart

The guest cart is disabled by default and **must remain disabled in production**
while the backend security gate is unresolved. Do not set
`NEXT_PUBLIC_ENABLE_GUEST_CART=true` in production. For local testing only, set
`NEXT_PUBLIC_ENABLE_GUEST_CART=true` and a reachable
`NEXT_PUBLIC_API_BASE_URL` at build time, then rebuild. A separate cart CORS
allowlist is required when frontend and API origins differ. The cart is not
connected to customer accounts, coupons, tax, shipping, checkout or payment.
Prices and stock are revalidated by the backend, but stock is not reserved.

The browser stores a 30-day guest bearer credential in local storage to
preserve the cart across visits. This credential is accessible to scripts on
the origin, including injected scripts. Review XSS controls, token storage,
backend abuse/rate limits and retention before enabling this feature on a
public deployment. Do not send the credential to analytics or place it in a
URL. The selected public main site currently has no backend and the feature is disabled.
This prototype requires the Web Locks API to coordinate guest-cart changes
across tabs; unsupported browsers show an error. It cannot synchronize
separate devices or other API clients. Verify `/cart` routing separately on
each static host.

Set `NEXT_PUBLIC_SITE_URL` at build time to the verified HTTPS site origin (for example, `https://example.com`) to emit an absolute canonical and Open Graph URL. Until an origin is confirmed, these URLs are intentionally omitted rather than pointing to a placeholder. Share metadata uses a text-only summary; no unapproved imagery or product information is included.

The listing shell can have a `/products` canonical, but its results are fetched
client-side and may not be indexed by all crawlers. All detail URLs share a
static HTML shell, so they cannot have unique server-rendered product titles,
descriptions, structured data or share previews. The detail shell is marked
`noindex` rather than emitting misleading duplicate metadata. Per-product SEO
requires a different rendering/hosting strategy and is outside this phase.

The decorative artwork is CSS-generated and is not a product photograph or a recreation of the VEROHA logo. The mobile navigation uses native HTML disclosure without client-side JavaScript.
