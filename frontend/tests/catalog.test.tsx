import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ListingResults } from "../app/products/listing";
import { ProductContent, ProductDetail } from "../app/product/product-detail";
import { CatalogListing } from "../app/products/listing";
import {
  apiBase, CatalogError, catalogHref, detailSlug, fetchProduct, fetchProducts, formatPrice, productHref, readCatalogQuery,
} from "../lib/catalog";
import type { Product, ProductPage } from "../lib/catalog";

const product: Product = {
  slug: "test-product-1", name: "Test product", description: "Test description",
  category: "Test category", sku: "TEST-1", shortDescription: "A short description",
  pricePaise: 123456, mrpPaise: 150000, inventoryQuantity: 3, inStock: true,
  discountPaise: 26544, discountPercent: 17, updatedAt: "2026-11-30T12:00:00.000Z",
  fragranceDetails: "Test details", topNotes: ["Test top"], heartNotes: ["Test heart"], baseNotes: ["Test base"],
  images: [{ url: "https://images.example.test/1.jpg", alt: "First view" }, { url: "https://images.example.test/2.jpg", alt: "Second view" }],
};
const query = readCatalogQuery(new URLSearchParams("search=rose%20%26%20wood&category=floral&sort=price-desc&page=2&pageSize=12"));
const data: ProductPage = { items: [product], page: 2, pageSize: 12, total: 30 };

test("query parsing, URL encoding, paging and money formatting", () => {
  assert.deepEqual(readCatalogQuery(new URLSearchParams("sort=unknown&page=-2&pageSize=999")), {
    search: "", category: "", sort: "newest", page: 1, pageSize: 12,
  });
  const params = new URL(catalogHref(query, 3), "https://site.test").searchParams;
  assert.equal(params.get("search"), "rose & wood");
  assert.equal(params.get("category"), "floral");
  assert.equal(params.get("sort"), "price-desc");
  assert.equal(params.get("page"), "3");
  assert.equal(productHref(product.slug), "/products/test-product-1");
  assert.equal(productHref("test / &"), "/products/test%20%2F%20%26");
  assert.equal(formatPrice(123456), "₹1,234.56");
  assert.equal(formatPrice(1), "₹0.01");
  assert.equal(formatPrice(Number.MAX_SAFE_INTEGER), "₹9,00,71,99,25,47,409.91");
  assert.equal(formatPrice(9007199254740899), "₹9,00,71,99,25,47,408.99");
});

test("detail slug resolution prefers the path and supports legacy links safely", () => {
  assert.equal(detailSlug("/products/test-product-1", "?slug=other&utm=1"), "test-product-1");
  assert.equal(detailSlug("/products/test-product-1/", "?x=1"), "test-product-1");
  assert.equal(detailSlug("/product", "?slug=test-product-1&utm=1"), "test-product-1");
  for (const [path, search] of [
    ["/products", "?slug=test-product-1"], ["/products/a/b", ""],
    ["/products/%2F", "?slug=test-product-1"], ["/products/%", ""],
    ["/products/Upper", ""], ["/product", "?slug=bad%2Fslug"],
  ]) assert.equal(detailSlug(path, search), null);
});

test("rejects malformed or inconsistent products on detail and listing", async () => {
  const original = globalThis.fetch;
  const invalid = [
    { mrpPaise: 0 }, { mrpPaise: -1 }, { pricePaise: -1 }, { pricePaise: 150001 },
    { pricePaise: 1.5 }, { pricePaise: Number.MAX_SAFE_INTEGER + 1 },
    { inventoryQuantity: -1 }, { inventoryQuantity: 1.5 }, { inStock: false }, { inStock: "true" },
    { discountPaise: 26545 }, { discountPercent: 18 }, { discountPercent: 17.5 },
    { sku: null }, { shortDescription: null }, { fragranceDetails: [] },
    { topNotes: ["valid", 1] }, { heartNotes: null }, { baseNotes: "note" },
    { updatedAt: "2026-02-30T12:00:00Z" }, { updatedAt: "not a date" },
    { updatedAt: "2026-11-30" }, { images: [{ url: 1, alt: "x" }] },
    { sku: undefined }, { fragranceDetails: undefined },
    ...["", "Upper", "-leading", "trailing-", "two--hyphens", "with space", "path/part", "é", "valid\n", "a".repeat(121)].map((slug) => ({ slug })),
  ];
  try {
    for (const change of invalid) {
      const bad = { ...product, ...change };
      globalThis.fetch = async () => Response.json(bad);
      await assert.rejects(fetchProduct(product.slug, "https://api.example.test"), CatalogError);
      globalThis.fetch = async () => Response.json({ ...data, items: [bad] });
      await assert.rejects(fetchProducts(query, "https://api.example.test"), CatalogError);
    }
    const extreme = {
      ...product, pricePaise: 1, mrpPaise: Number.MAX_SAFE_INTEGER,
      discountPaise: Number.MAX_SAFE_INTEGER - 1, discountPercent: 99,
    };
    globalThis.fetch = async () => Response.json(extreme);
    assert.deepEqual(await fetchProduct(product.slug, "https://api.example.test"), extreme);
    globalThis.fetch = async () => Response.json({ ...extreme, discountPercent: 100 });
    await assert.rejects(fetchProduct(product.slug, "https://api.example.test"), CatalogError);
    globalThis.fetch = async () => Response.json(product);
    await assert.rejects(fetchProduct("other-product", "https://api.example.test"), CatalogError);
    const longest = { ...product, slug: "a".repeat(120) };
    globalThis.fetch = async () => Response.json(longest);
    assert.deepEqual(await fetchProduct(longest.slug, "https://api.example.test"), longest);
  } finally {
    globalThis.fetch = original;
  }
});

test("base URL validation rejects credentials, queries and insecure remote HTTP", () => {
  for (const value of [undefined, "", "/api", "http://example.test", "https://u:p@example.test", "https://example.test?x=1", "https://example.test/#x"]) {
    assert.equal(apiBase(value), null);
  }
  assert.equal(apiBase("http://localhost:3001/"), "http://localhost:3001");
  assert.equal(apiBase("https://api.example.test/prefix/"), "https://api.example.test/prefix");
});

test("API calls encode search and slugs, validate data, and handle failures", async () => {
  const original = globalThis.fetch;
  const calls: string[] = [];
  try {
    globalThis.fetch = async (input, init) => {
      calls.push(String(input));
      assert.equal(init?.credentials, "omit");
      return Response.json(calls.length === 1 ? data : product);
    };
    assert.deepEqual(await fetchProducts(query, "https://api.example.test"), data);
    assert.deepEqual(await fetchProduct(product.slug, "https://api.example.test"), product);
    const url = new URL(calls[0]);
    assert.equal(url.pathname, "/v1/products");
    assert.equal(url.searchParams.get("search"), query.search);
    assert.equal(url.searchParams.get("page"), "2");
    assert.equal(calls[1], `https://api.example.test/v1/products/${encodeURIComponent(product.slug)}`);

    globalThis.fetch = async () => new Response(null, { status: 404 });
    await assert.rejects(fetchProduct("absent", "https://api.example.test"), (error: unknown) => error instanceof CatalogError && error.kind === "not-found");
    globalThis.fetch = async () => { throw new TypeError("offline"); };
    await assert.rejects(fetchProducts(query, "https://api.example.test"), (error: unknown) => error instanceof CatalogError && error.kind === "unavailable");
    await assert.rejects(fetchProduct("x", undefined), (error: unknown) => error instanceof CatalogError && error.kind === "config");
    globalThis.fetch = async () => Response.json({ ...product, pricePaise: 1.5 });
    await assert.rejects(fetchProduct(product.slug, "https://api.example.test"), (error: unknown) => error instanceof CatalogError && error.kind === "unavailable");
    globalThis.fetch = async () => Response.json({ ...product, images: [{ url: "/image.jpg", alt: "Image" }, { url: "javascript:alert(1)", alt: "Unsafe" }] });
    assert.deepEqual((await fetchProduct(product.slug, "https://api.example.test")).images, [{ url: "https://api.example.test/image.jpg", alt: "Image" }]);
  } finally {
    globalThis.fetch = original;
  }
});

test("listing exposes labelled filters, encoded links, pagination and empty state", () => {
  const html = renderToStaticMarkup(<ListingResults query={query} data={data} />);
  assert.match(html, /<form[^>]*action="\/products"/);
  for (const name of ["search", "category", "sort"]) assert.match(html, new RegExp(`name="${name}"`));
  assert.match(html, /value="price-desc" selected/);
  assert.match(html, /aria-label="Product pages"/);
  assert.match(html, /page=1&amp;pageSize=12/);
  assert.match(html, /page=3&amp;pageSize=12/);
  assert.match(html, /href="\/products\/test-product-1"/);
  assert.match(html, /alt="First view"/);
  assert.match(html, /A short description/);
  assert.match(html, /Price: ₹1,234.56/);
  assert.match(html, /MRP: <s>₹1,500.00<\/s>/);
  assert.match(html, /Save ₹265.44 \(17% off\)/);
  assert.match(html, /In stock/);
  assert.match(renderToStaticMarkup(<ListingResults query={query} data={{ ...data, items: [], total: 0, page: 1 }} />), /No products found/);
});

test("static shells expose loading states and gallery controls", () => {
  assert.match(renderToStaticMarkup(<CatalogListing />), /role="status">Loading products/);
  assert.match(renderToStaticMarkup(<ProductDetail />), /role="status">Loading product/);
  const html = renderToStaticMarkup(<ProductContent product={product} />);
  assert.match(html, /Test product/);
  assert.match(html, /Test description/);
  assert.match(html, /A short description/);
  assert.match(html, /SKU: TEST-1/);
  assert.match(html, /Fragrance details/);
  assert.match(html, /Test details/);
  for (const text of ["Top notes", "Test top", "Heart notes", "Test heart", "Base notes", "Test base"]) assert.ok(html.includes(text));
  assert.match(html, /Save ₹265.44 \(17% off\)/);
  assert.match(html, /aria-label="View image 1" aria-pressed="true"/);
  assert.match(html, /aria-label="View image 2" aria-pressed="false"/);
  assert.match(renderToStaticMarkup(<ProductContent product={{ ...product, images: [] }} />), /No image available/);
});

test("full price, out of stock, empty optional details and small discounts render accurately", () => {
  const fullPrice: Product = {
    ...product, pricePaise: 150000, discountPaise: 0, discountPercent: 0,
    inventoryQuantity: 0, inStock: false, shortDescription: "", description: "",
    fragranceDetails: null, topNotes: [], heartNotes: [" "], baseNotes: [],
  };
  for (const html of [
    renderToStaticMarkup(<ProductContent product={fullPrice} />),
    renderToStaticMarkup(<ListingResults query={query} data={{ ...data, items: [fullPrice] }} />),
  ]) {
    assert.match(html, /Price: ₹1,500.00/);
    assert.match(html, /MRP: ₹1,500.00/);
    assert.match(html, /Out of stock/);
    assert.doesNotMatch(html, /<s>|Save |% off|Fragrance details|Top notes|Heart notes|Base notes/);
  }
  const tinyDiscount: Product = { ...fullPrice, pricePaise: 149999, discountPaise: 1 };
  const html = renderToStaticMarkup(<ProductContent product={tinyDiscount} />);
  assert.match(html, /MRP: <s>₹1,500.00<\/s>/);
  assert.match(html, /Save ₹0.01/);
  assert.doesNotMatch(html, /% off/);
  const extreme: Product = {
    ...fullPrice, pricePaise: 1, mrpPaise: Number.MAX_SAFE_INTEGER,
    discountPaise: Number.MAX_SAFE_INTEGER - 1, discountPercent: 99,
  };
  const extremeHtml = renderToStaticMarkup(<ProductContent product={extreme} />);
  assert.match(extremeHtml, /Save ₹9,00,71,99,25,47,409.90 \(99% off\)/);
});
