# Catalog browser tests

From `frontend/`, with Node 22:

```sh
npm ci
npx playwright install chromium
npm run test:e2e
```

The suite builds the static export with a test-only API URL, starts a local
static server on `127.0.0.1:43127`, and intercepts the API and image requests
on `127.0.0.1:43128` with synthetic fixtures. Both desktop and mobile
Chromium exercise only home, catalog and product detail. No real API, database,
cart or authentication is used. Ports must be free. The test build replaces
the local `out/` export; rebuild with the intended public API URL afterwards.

The test server implements its own narrow clean-URL mappings. Passing these
tests does **not** verify Amplify rewrites, deployment, actual API/CORS,
PostgreSQL, or per-product SEO. See the frontend README for those limitations.
The frontend CI job runs this suite using Chromium.
