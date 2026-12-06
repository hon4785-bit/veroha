import { apiBase } from "./catalog";

export type CartItem = {
  slug: string;
  sku: string;
  name: string;
  quantity: number;
  unitPricePaise: number;
  lineSubtotalPaise: number;
  availability: "available" | "inactive" | "insufficient_stock";
};

export type CartSnapshot = {
  items: CartItem[];
  subtotalPaise: number;
  discountPaise: number;
  merchandiseTotalPaise: number;
  allItemsAvailable: boolean;
};

export type CartCredential = { token: string; expiresAt: string };
export type CartErrorKind = "config" | "storage" | "expired" | "conflict" | "unsupported" | "unavailable";

export class CartError extends Error {
  constructor(public kind: CartErrorKind) {
    super(kind);
  }
}

const storageKey = "veroha.guest-cart";
const tokenPattern = /^[A-Za-z0-9_-]{43}(?![\s\S])/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*(?![\s\S])/;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function integer(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function credential(value: unknown): value is CartCredential {
  return record(value) && typeof value.token === "string" && tokenPattern.test(value.token) &&
    typeof value.expiresAt === "string" && Number.isFinite(Date.parse(value.expiresAt));
}

function snapshot(value: unknown): value is CartSnapshot {
  if (!record(value) || !Array.isArray(value.items) || value.items.length > 50 ||
      !integer(value.subtotalPaise) || !integer(value.discountPaise) ||
      !integer(value.merchandiseTotalPaise) || typeof value.allItemsAvailable !== "boolean") return false;
  let total = 0;
  const slugs = new Set<string>();
  for (const item of value.items) {
    if (!record(item) || typeof item.slug !== "string" || !slugPattern.test(item.slug) ||
        item.slug.length > 120 || slugs.has(item.slug) || typeof item.sku !== "string" ||
        typeof item.name !== "string" || !integer(item.quantity) || item.quantity < 1 || item.quantity > 99 ||
        !integer(item.unitPricePaise) || !integer(item.lineSubtotalPaise) ||
        BigInt(item.unitPricePaise) * BigInt(item.quantity) !== BigInt(item.lineSubtotalPaise) ||
        typeof item.availability !== "string" ||
        !["available", "inactive", "insufficient_stock"].includes(item.availability)) return false;
    slugs.add(item.slug);
    total += item.lineSubtotalPaise;
    if (!Number.isSafeInteger(total)) return false;
  }
  return total === value.subtotalPaise && value.discountPaise <= total &&
    value.merchandiseTotalPaise === total - value.discountPaise &&
    value.allItemsAvailable === value.items.every((item: CartItem) => item.availability === "available");
}

export function readCartCredential(storage: Storage): CartCredential | null {
  let raw: string | null;
  try {
    raw = storage.getItem(storageKey);
  } catch {
    throw new CartError("storage");
  }
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw) as unknown;
  } catch {
    throw new CartError("storage");
  }
  if (!credential(value)) throw new CartError("storage");
  if (Date.parse(value.expiresAt) <= Date.now()) {
    clearCartCredential(storage);
    throw new CartError("expired");
  }
  return value;
}

export function saveCartCredential(storage: Storage, value: CartCredential): void {
  try {
    storage.setItem(storageKey, JSON.stringify(value));
  } catch {
    throw new CartError("storage");
  }
}

export function clearCartCredential(storage: Storage): void {
  try {
    storage.removeItem(storageKey);
  } catch {
    throw new CartError("storage");
  }
}

export async function withCartLock<T>(action: () => Promise<T>): Promise<T> {
  if (!navigator.locks) throw new CartError("unsupported");
  return navigator.locks.request("veroha.guest-cart", async () => {
    try {
      return await action();
    } catch (error) {
      if (error instanceof CartError && error.kind === "expired") {
        clearCartCredential(window.localStorage);
      }
      throw error;
    }
  });
}

async function request(path: string, method: string, base: string | undefined, token?: string, body?: unknown): Promise<unknown> {
  const origin = apiBase(base);
  if (!origin) throw new CartError("config");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${origin}${path}`, {
      method,
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (response.status === 401) throw new CartError("expired");
    if (response.status === 409) throw new CartError("conflict");
    if (!response.ok) throw new CartError("unavailable");
    return await response.json() as unknown;
  } catch (error) {
    if (error instanceof CartError) throw error;
    throw new CartError("unavailable");
  } finally {
    clearTimeout(timeout);
  }
}

export async function createCart(base: string | undefined): Promise<CartCredential> {
  const value = await request("/v1/cart", "POST", base);
  if (!credential(value) || Date.parse(value.expiresAt) <= Date.now()) throw new CartError("unavailable");
  return value;
}

export async function fetchCart(base: string | undefined, token: string): Promise<CartSnapshot> {
  const value = await request("/v1/cart", "GET", base, token);
  if (!snapshot(value)) throw new CartError("unavailable");
  return value;
}

export async function updateCart(base: string | undefined, token: string, slug: string, quantity: number | null): Promise<CartSnapshot> {
  if (!slugPattern.test(slug) || slug.length > 120 ||
      (quantity !== null && (!Number.isInteger(quantity) || quantity < 1 || quantity > 99))) {
    throw new CartError("unavailable");
  }
  const value = await request(`/v1/cart/items/${encodeURIComponent(slug)}`, quantity === null ? "DELETE" : "PUT", base, token,
    quantity === null ? undefined : { quantity });
  if (!snapshot(value)) throw new CartError("unavailable");
  return value;
}
