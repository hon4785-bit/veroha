// Test-only static host: these clean-URL mappings are not Amplify configuration.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

const root = resolve("out");
const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

createServer(async (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405).end();
    return;
  }
  try {
    const url = new URL(req.url ?? "/", "http://127.0.0.1:43127");
    const pathname = decodeURIComponent(url.pathname);
    const cleanRoutes = { "/": "/index.html", "/products": "/products.html", "/product": "/product.html", "/cart": "/cart.html" };
    // Emulate the documented narrow Amplify 200 rewrite, not a 404 fallback.
    const productShell = /^\/products\/[a-z0-9]+(-[a-z0-9]+)*\/?$/.test(url.pathname);
    const filename = resolve(root, `.${productShell ? "/product.html" : cleanRoutes[pathname] ?? pathname}`);
    if (!filename.startsWith(root + sep)) {
      res.writeHead(404).end();
      return;
    }
    const body = await readFile(filename);
    res.writeHead(200, {
      "Content-Type": contentTypes[extname(filename)] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch (error) {
    if (error instanceof URIError || error?.code === "ENOENT" || error?.code === "ENOTDIR") {
      res.writeHead(404).end();
      return;
    }
    console.error("Static test server failed:", error);
    res.writeHead(500).end();
  }
}).listen(43127, "127.0.0.1");
