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

The browser calls `GET /v1/products` and `GET /v1/products/:slug` on that base.
Category is a free-text filter because the agreed contract has no category-list
endpoint. Pagination, sort and filters are reflected in the `/products` query
string. Product URLs are `/product?slug=...`, with the slug encoded. Relative
image URLs are resolved against the configured API base; use publicly
reachable HTTPS images on an HTTPS site.

**Amplify deployment blocker:** no catalog clean-URL rewrite configuration is
provided or verified in this repository. Before deployment, confirm that the
target host serves `/products` from `/products.html` and `/product` from
`/product.html`, or configure narrowly scoped 200 rewrites for those routes.
Preserve query strings (including `slug`), assets and normal 404 handling; do
not use an unverified catch-all. Verify direct visits and refreshes on the
actual Amplify environment. No live hosting change is made here.

Deploy the contents of `out/` to a static host that serves `/products` and
`/product` as their exported HTML files and preserves query strings, including
on direct visits and refreshes. Configure appropriate clean-URL handling for
the host; `next start` is not a static-export server. The API and images must
be reachable by the visitor, not just by the build server. The backend permits
cross-origin, credential-free GET requests to its two public catalog routes.
Any intervening proxy or WAF must preserve the CORS response header. Same-origin
hosting via an existing approved proxy is another option.

Set `NEXT_PUBLIC_SITE_URL` at build time to the verified HTTPS site origin (for example, `https://example.com`) to emit an absolute canonical and Open Graph URL. Until an origin is confirmed, these URLs are intentionally omitted rather than pointing to a placeholder. Share metadata uses a text-only summary; no unapproved imagery or product information is included.

The listing shell can have a `/products` canonical, but its results are fetched
client-side and may not be indexed by all crawlers. All detail URLs share a
static HTML shell, so they cannot have unique server-rendered product titles,
descriptions, structured data or share previews. The detail shell is marked
`noindex` rather than emitting misleading duplicate metadata. Per-product SEO
requires a different rendering/hosting strategy and is outside this phase.

The decorative artwork is CSS-generated and is not a product photograph or a recreation of the VEROHA logo. The mobile navigation uses native HTML disclosure without client-side JavaScript.
