import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import Home from "../app/page";
import { createMetadata } from "../lib/metadata";

test("landing page navigation points to existing sections", () => {
  const html = renderToStaticMarkup(<Home />);
  assert.match(html, /<main id="main">/);
  assert.match(html, /<h1 id="hero-title">/);
  assert.match(html, /<details class="mobile-nav">/);
  assert.match(html, /<summary>/);
  assert.match(html, /alt="VEROHA"/);
  assert.match(html, /veroha-logo\.png/);
  for (const id of ["top", "main", "story", "craft", "collection", "philosophy"]) {
    assert.match(html, new RegExp(`href="#${id}"`));
    assert.match(html, new RegExp(`id="${id}"`));
  }
});

test("teaser does not present catalog or purchase information", () => {
  const html = renderToStaticMarkup(<Home />);
  assert.match(html, /OUR FRAGRANCE STORY IS UNFOLDING/);
  assert.doesNotMatch(html, /₹|add to cart|buy now/i);
});

test("catalog navigation is shown only when the catalog API is configured", () => {
  const original = process.env.NEXT_PUBLIC_API_BASE_URL;
  try {
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
    assert.doesNotMatch(renderToStaticMarkup(<Home />), /Browse products/);
    process.env.NEXT_PUBLIC_API_BASE_URL = "https://api.example.test";
    assert.match(renderToStaticMarkup(<Home />), /Browse products/);
  } finally {
    if (original === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
    else process.env.NEXT_PUBLIC_API_BASE_URL = original;
  }
});

test("canonical and share URLs require a valid HTTPS origin", () => {
  assert.equal(createMetadata().alternates, undefined);
  for (const value of ["not a URL", "http://example.com", "https://example.com/path", "https://user:pass@example.com"]) {
    assert.equal(createMetadata(value).alternates, undefined);
  }
  const metadata = createMetadata("https://example.com");
  assert.equal(metadata.metadataBase?.toString(), "https://example.com/");
  assert.equal(metadata.alternates?.canonical, "/");
});

test("styles respect reduced motion and keyboard focus", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /:focus-visible/);
});
