import { expect, test } from "@playwright/test";

test("customer can browse from home, add to cart, and manage server totals", async ({ page }) => {
  const token = "A".repeat(43);
  let quantity = 0;
  const product = {
    slug: "fixture-product", name: "Fixture Product", description: "", category: "Fixture",
    sku: "TEST-SKU", shortDescription: "", pricePaise: 90000, mrpPaise: 100000,
    fragranceDetails: null, topNotes: [], heartNotes: [], baseNotes: [],
    inventoryQuantity: 3, inStock: true, discountPaise: 10000, discountPercent: 10,
    updatedAt: "2026-01-01T00:00:00.000Z", images: [],
  };
  function snapshot() {
    return {
      items: quantity ? [{
        slug: product.slug, sku: product.sku, name: product.name, quantity,
        unitPricePaise: 90000, lineSubtotalPaise: 90000 * quantity, availability: "available",
      }] : [],
      subtotalPaise: 90000 * quantity, discountPaise: 0,
      merchandiseTotalPaise: 90000 * quantity, allItemsAvailable: true,
    };
  }
  await page.route("http://127.0.0.1:43128/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization,content-type",
      "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    };
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
    } else if (url.pathname === "/v1/products") {
      await route.fulfill({ json: { items: [product], page: 1, pageSize: 12, total: 1 }, headers });
    } else if (url.pathname === "/v1/products/fixture-product") {
      await route.fulfill({ json: product, headers });
    } else if (url.pathname === "/v1/cart" && request.method() === "POST") {
      await route.fulfill({ status: 201, json: { token, expiresAt: "2030-01-01T00:00:00.000Z" }, headers });
    } else if (url.pathname === "/v1/cart" && request.method() === "GET") {
      expect(request.headers().authorization).toBe(`Bearer ${token}`);
      await route.fulfill({ json: snapshot(), headers });
    } else if (url.pathname === "/v1/cart/items/fixture-product" && request.method() === "PUT") {
      expect(request.headers().authorization).toBe(`Bearer ${token}`);
      expect(Object.keys(request.postDataJSON())).toEqual(["quantity"]);
      quantity = request.postDataJSON().quantity;
      await route.fulfill({ json: snapshot(), headers });
    } else if (url.pathname === "/v1/cart/items/fixture-product" && request.method() === "DELETE") {
      quantity = 0;
      await route.fulfill({ json: snapshot(), headers });
    } else {
      await route.fulfill({ status: 404, json: {}, headers });
    }
  });

  await page.goto("/");
  await page.getByRole("link", { name: "Browse products" }).click();
  await expect(page).toHaveURL(/\/products$/);
  await page.getByRole("link", { name: /Fixture Product/ }).click();
  await expect(page).toHaveURL(/\/products\/fixture-product$/);
  await expect(page.getByRole("heading", { name: "Fixture Product" })).toBeVisible();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByText("Added to cart.")).toBeVisible();
  await page.getByRole("link", { name: "Cart, 1 item" }).click();
  await expect(page.getByText("Subtotal: ₹900.00")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Subtotal: ₹900.00")).toBeVisible();
  await page.getByRole("button", { name: "Increase Fixture Product quantity" }).click();
  await expect(page.getByText("Subtotal: ₹1,800.00")).toBeVisible();
  await page.getByRole("button", { name: "Decrease Fixture Product quantity" }).click();
  await expect(page.getByText("Subtotal: ₹900.00")).toBeVisible();
  await page.getByRole("button", { name: "Remove Fixture Product" }).click();
  await expect(page.getByText("Your cart is empty.")).toBeVisible();
});

test("simultaneous tabs share one guest cart without losing additions", async ({ page, context }) => {
  const token = "B".repeat(43);
  let quantity = 0;
  let created = 0;
  const product = {
    slug: "fixture-product", name: "Fixture Product", description: "", category: "Fixture",
    sku: "TEST-SKU", shortDescription: "", pricePaise: 100, mrpPaise: 100,
    fragranceDetails: null, topNotes: [], heartNotes: [], baseNotes: [],
    inventoryQuantity: 3, inStock: true, discountPaise: 0, discountPercent: 0,
    updatedAt: "2026-01-01T00:00:00.000Z", images: [],
  };
  await context.route("http://127.0.0.1:43128/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const headers = {
      "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization,content-type",
      "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    };
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
    } else if (path === "/v1/products/fixture-product") {
      await route.fulfill({ json: product, headers });
    } else if (path === "/v1/cart" && request.method() === "POST") {
      created += 1;
      await new Promise((resolve) => setTimeout(resolve, 100));
      await route.fulfill({ status: 201, json: { token, expiresAt: "2030-01-01T00:00:00.000Z" }, headers });
    } else if (path === "/v1/cart" || path === "/v1/cart/items/fixture-product") {
      if (request.method() === "PUT") quantity = request.postDataJSON().quantity;
      await route.fulfill({ json: {
        items: quantity ? [{ slug: product.slug, sku: product.sku, name: product.name, quantity,
          unitPricePaise: 100, lineSubtotalPaise: 100 * quantity, availability: "available" }] : [],
        subtotalPaise: 100 * quantity, discountPaise: 0, merchandiseTotalPaise: 100 * quantity, allItemsAvailable: true,
      }, headers });
    } else {
      await route.fulfill({ status: 404, json: {}, headers });
    }
  });

  const other = await context.newPage();
  await Promise.all([
    page.goto("/product?slug=fixture-product"),
    other.goto("/product?slug=fixture-product"),
  ]);
  const first = page.getByRole("button", { name: "Add to cart" });
  const second = other.getByRole("button", { name: "Add to cart" });
  await Promise.all([expect(first).toBeEnabled(), expect(second).toBeEnabled()]);
  await Promise.all([first.click(), second.click()]);
  await Promise.all([
    expect(page.getByText("Added to cart.")).toBeVisible(),
    expect(other.getByText("Added to cart.")).toBeVisible(),
  ]);
  expect(created).toBe(1);
  expect(quantity).toBe(2);
  await page.goto("/cart");
  await expect(page.getByText("Subtotal: ₹2.00")).toBeVisible();
});
