import assert from "node:assert/strict";
import test from "node:test";
import { CartError, createCart, fetchCart, readCartCredential, updateCart, withCartLock } from "../lib/cart";

const token = "A".repeat(43);
const empty = {
  items: [], subtotalPaise: 0, discountPaise: 0, merchandiseTotalPaise: 0, allItemsAvailable: true,
};

test("cart requests use bearer credentials and server totals", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (input, init) => {
      assert.equal(String(input), "https://api.example.test/v1/cart/items/test-product");
      assert.equal(init?.method, "PUT");
      assert.equal(init?.credentials, "omit");
      assert.equal(init?.cache, "no-store");
      assert.deepEqual(JSON.parse(String(init?.body)), { quantity: 2 });
      assert.equal((init?.headers as Record<string, string>).Authorization, `Bearer ${token}`);
      return Response.json({
        items: [{ slug: "test-product", sku: "TEST", name: "Test", quantity: 2, unitPricePaise: 100, lineSubtotalPaise: 200, availability: "available" }],
        subtotalPaise: 200, discountPaise: 0, merchandiseTotalPaise: 200, allItemsAvailable: true,
      });
    };
    assert.equal((await updateCart("https://api.example.test", token, "test-product", 2)).subtotalPaise, 200);
    await assert.rejects(updateCart("https://api.example.test", token, "test-product", 100), CartError);
    await assert.rejects(updateCart("https://api.example.test", token, "test-product\n", 1), CartError);
  } finally {
    globalThis.fetch = original;
  }
});

test("rejects malformed or inconsistent cart responses and expired credentials", async () => {
  const original = globalThis.fetch;
  try {
    for (const bad of [
      { ...empty, subtotalPaise: 1 },
      { ...empty, discountPaise: 1 },
      { ...empty, allItemsAvailable: false },
      { ...empty, items: [{ slug: "test", sku: "TEST", name: "Test", quantity: 2, unitPricePaise: 100, lineSubtotalPaise: 1, availability: "available" }] },
    ]) {
      globalThis.fetch = async () => Response.json(bad);
      await assert.rejects(fetchCart("https://api.example.test", token), CartError);
    }
    globalThis.fetch = async () => new Response(null, { status: 401 });
    await assert.rejects(fetchCart("https://api.example.test", token), (error) => error instanceof CartError && error.kind === "expired");
    globalThis.fetch = async () => Response.json({ token: "invalid", expiresAt: "2030-01-01T00:00:00.000Z" });
    await assert.rejects(createCart("https://api.example.test"), CartError);
    globalThis.fetch = async () => Response.json({ token: `${token}\n`, expiresAt: "2030-01-01T00:00:00.000Z" });
    await assert.rejects(createCart("https://api.example.test"), CartError);
  } finally {
    globalThis.fetch = original;
  }
});

test("cart availability must be a recognized string, not a coercible value", async () => {
  const original = globalThis.fetch;
  const item = {
    slug: "test", sku: "TEST", name: "Test", quantity: 1,
    unitPricePaise: 100, lineSubtotalPaise: 100,
  };
  try {
    for (const availability of ["available", "inactive", "insufficient_stock"]) {
      const cart = {
        items: [{ ...item, availability }], subtotalPaise: 100, discountPaise: 0,
        merchandiseTotalPaise: 100, allItemsAvailable: availability === "available",
      };
      globalThis.fetch = async () => Response.json(cart);
      assert.deepEqual(await fetchCart("https://api.example.test", token), cart);

      globalThis.fetch = async () => Response.json({
        ...cart, items: [{ ...item, availability: [availability] }], allItemsAvailable: false,
      });
      await assert.rejects(fetchCart("https://api.example.test", token),
        (error) => error instanceof CartError && error.kind === "unavailable");
    }
  } finally {
    globalThis.fetch = original;
  }
});

test("expired saved carts are cleared and storage errors are surfaced", () => {
  let value: string | null = JSON.stringify({ token, expiresAt: "2020-01-01T00:00:00.000Z" });
  const storage: Storage = {
    getItem: () => value,
    setItem: () => {},
    removeItem: () => { value = null; },
    clear: () => {},
    key: () => null,
    length: 1,
  };
  assert.throws(() => readCartCredential(storage), (error) => error instanceof CartError && error.kind === "expired");
  assert.equal(value, null);
  storage.getItem = () => { throw new Error("blocked"); };
  assert.throws(() => readCartCredential(storage), (error) => error instanceof CartError && error.kind === "storage");
});

test("cart changes fail closed without browser-wide locking", async () => {
  let called = false;
  await assert.rejects(withCartLock(async () => { called = true; }), (error) => error instanceof CartError && error.kind === "unsupported");
  assert.equal(called, false);
});
