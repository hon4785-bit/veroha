# VEROHA frontend

Static, server-rendered Next.js App Router landing page. No API or credentials are required.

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

Set `NEXT_PUBLIC_SITE_URL` at build time to the verified HTTPS site origin (for example, `https://example.com`) to emit an absolute canonical and Open Graph URL. Until an origin is confirmed, these URLs are intentionally omitted rather than pointing to a placeholder. Share metadata uses a text-only summary; no unapproved imagery or product information is included.

The decorative artwork is CSS-generated and is not a product photograph or a recreation of the VEROHA logo. The mobile navigation uses native HTML disclosure without client-side JavaScript.
