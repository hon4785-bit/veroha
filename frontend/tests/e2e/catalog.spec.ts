import { expect, test } from "@playwright/test";

// Synthetic test data is fulfilled locally by Playwright, never by a live API.
const product = {
  slug: "fixture-product",
  name: "Fixture Product",
  description: "Fixture description",
  category: "Fixture category",
  sku: "TEST-SKU",
  shortDescription: "Fixture summary",
  pricePaise: 90000,
  mrpPaise: 100000,
  fragranceDetails: "Fixture details",
  topNotes: ["Fixture top note"],
  heartNotes: [],
  baseNotes: [],
  inventoryQuantity: 2,
  inStock: true,
  discountPaise: 10000,
  discountPercent: 10,
  updatedAt: "2026-01-01T00:00:00.000Z",
  images: [
    { url: "http://127.0.0.1:43128/fixture-1.svg", alt: "Fixture first view" },
    { url: "http://127.0.0.1:43128/fixture-2.svg", alt: "Fixture second view" },
  ],
};

test.beforeEach(async ({ page }) => {
  await page.route("http://127.0.0.1:43128/**", async (route) => {
    const url = new URL(route.request().url());
    const headers = { "Access-Control-Allow-Origin": "*" };
    if (url.pathname === "/v1/products") {
      const search = (url.searchParams.get("search") ?? "").trim().toLowerCase();
      const items = product.name.toLowerCase().includes(search) ? [product] : [];
      await route.fulfill({ json: { items, page: 1, pageSize: 12, total: items.length }, headers });
    } else if (url.pathname === `/v1/products/${product.slug}`) {
      await route.fulfill({ json: product, headers });
    } else if (url.pathname === "/fixture-1.svg" || url.pathname === "/fixture-2.svg") {
      await route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>',
        headers,
      });
    } else {
      await route.fulfill({ status: 404, json: { error: "Not found" }, headers });
    }
  });
});

test("home to filtered products to product detail and gallery", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Browse products" }).click();
  await expect(page).toHaveURL(/\/products$/);
  await expect(page.getByRole("heading", { name: "Products" })).toBeVisible();
  await expect(page.getByText("Fixture Product")).toBeVisible();
  await expect(page.getByText("Price: ₹900.00")).toBeVisible();
  await expect(page.getByText("Save ₹100.00 (10% off)")).toBeVisible();
  await expect(page.getByText("In stock")).toBeVisible();

  await page.getByRole("searchbox", { name: "Search" }).fill("fixture");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/search=fixture/);
  await page.getByRole("link", { name: /Fixture Product/ }).click();
  await expect(page).toHaveURL(/\/products\/fixture-product$/);
  await expect(page.getByRole("heading", { name: "Fixture Product" })).toBeVisible();
  await expect(page.getByText("SKU: TEST-SKU")).toBeVisible();
  await expect(page.getByText("Fixture top note")).toBeVisible();
  await expect(page.getByAltText("Fixture first view")).toBeVisible();
  await page.getByRole("button", { name: "View image 2" }).click();
  await expect(page.getByAltText("Fixture second view")).toBeVisible();
  await expect(page.getByRole("button", { name: "View image 2" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Fixture Product" })).toBeVisible();
});

test("direct product path preserves query on refresh and takes precedence over legacy slug", async ({ page }) => {
  const url = "/products/fixture-product?utm_source=test&slug=missing-product&x=a%20b";
  const response = await page.goto(url);
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(new RegExp("/products/fixture-product\\?utm_source=test&slug=missing-product&x=a%20b$"));
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.getByRole("heading", { name: "Fixture Product" })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(new RegExp("/products/fixture-product\\?utm_source=test&slug=missing-product&x=a%20b$"));
  await expect(page.getByRole("heading", { name: "Fixture Product" })).toBeVisible();
});

test("legacy links, missing products and unrelated paths retain their behavior", async ({ page, request }) => {
  await page.goto("/product?slug=fixture-product&utm_source=test");
  await expect(page.getByRole("heading", { name: "Fixture Product" })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/\/product\?slug=fixture-product&utm_source=test$/);
  await expect(page.getByRole("heading", { name: "Fixture Product" })).toBeVisible();
  await page.goto("/products/missing-product?utm_source=test");
  await expect(page.getByRole("heading", { name: "Product not found" })).toBeVisible();
  expect((await request.get("/products/fixture-product/nested")).status()).toBe(404);
  expect((await request.get("/unknown-route")).status()).toBe(404);
});

test("empty catalog and missing detail show safe states", async ({ page }) => {
  await page.goto("/products?search=missing");
  await expect(page.getByText("No products found. Try another search or category.")).toBeVisible();
  await page.goto("/product?slug=missing-product");
  await expect(page.getByRole("heading", { name: "Product not found" })).toBeVisible();
});
