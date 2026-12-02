export type Product = {
  slug: string;
  name: string;
  description: string;
  category: string;
  sku: string;
  shortDescription: string;
  pricePaise: number;
  mrpPaise: number;
  fragranceDetails: string | null;
  topNotes: string[];
  heartNotes: string[];
  baseNotes: string[];
  inventoryQuantity: number;
  inStock: boolean;
  discountPaise: number;
  discountPercent: number;
  updatedAt: string;
  images: { url: string; alt: string }[];
};

export type ProductPage = {
  items: Product[];
  page: number;
  pageSize: number;
  total: number;
};

export const sorts = ["newest", "name-asc", "price-asc", "price-desc"] as const;
export type Sort = (typeof sorts)[number];
export type CatalogQuery = {
  search: string;
  category: string;
  sort: Sort;
  page: number;
  pageSize: number;
};

function positiveInteger(value: string | null, fallback: number, max: number): number {
  if (!value || !/^[1-9]\d*$/.test(value)) return fallback;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed <= max ? parsed : fallback;
}

export function readCatalogQuery(params: URLSearchParams): CatalogQuery {
  const sort = params.get("sort");
  return {
    search: params.get("search") ?? "",
    category: params.get("category") ?? "",
    sort: sorts.find((item) => item === sort) ?? "newest",
    page: positiveInteger(params.get("page"), 1, 1000000),
    pageSize: positiveInteger(params.get("pageSize"), 12, 100),
  };
}

export function catalogHref(query: CatalogQuery, page: number): string {
  const params = new URLSearchParams({
    search: query.search,
    category: query.category,
    sort: query.sort,
    page: String(page),
    pageSize: String(query.pageSize),
  });
  return `/products?${params}`;
}

export function productHref(slug: string): string {
  return `/products/${encodeURIComponent(slug)}`;
}

// Path URLs take precedence; the query-based shell remains available for old links.
export function detailSlug(pathname: string, search: string): string | null {
  const match = /^\/products\/([^/]+)\/?$/.exec(pathname);
  if (match) {
    try {
      const slug = decodeURIComponent(match[1]);
      return validSlug(slug) ? slug : null;
    } catch {
      return null;
    }
  }
  if (pathname === "/product" || pathname === "/product/") {
    const slug = new URLSearchParams(search).get("slug");
    return validSlug(slug) ? slug : null;
  }
  return null;
}

export function apiBase(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const localHttp = url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol !== "https:" && !localHttp) || url.username || url.password || url.search || url.hash) return null;
    return url.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

export class CatalogError extends Error {
  constructor(public kind: "config" | "not-found" | "unavailable") {
    super(kind);
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function imageUrl(value: string, base: string): string | null {
  if (!value.trim()) return null;
  try {
    const url = new URL(value, `${base}/`);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function nonnegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function stringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item: unknown) => typeof item === "string");
}

function validSlug(value: unknown): value is string {
  return typeof value === "string" && value.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*(?![\s\S])/.test(value);
}

function isoTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match || !Number.isFinite(Date.parse(value))) return false;
  const [, year, month, day, hour, minute, second, zone] = match;
  const y = Number(year), m = Number(month), d = Number(day);
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return m >= 1 && m <= 12 && d >= 1 && d <= days[m - 1] &&
    Number(hour) <= 23 && Number(minute) <= 59 && Number(second) <= 59 &&
    (zone === "Z" || (Number(zone.slice(1, 3)) <= 23 && Number(zone.slice(4, 6)) <= 59));
}

function isProduct(value: unknown): value is Product {
  if (!record(value) || !nonnegativeInteger(value.pricePaise) ||
    !nonnegativeInteger(value.mrpPaise) || value.mrpPaise === 0 ||
    value.pricePaise > value.mrpPaise || !nonnegativeInteger(value.inventoryQuantity) ||
    !nonnegativeInteger(value.discountPaise) || !nonnegativeInteger(value.discountPercent)) return false;
  const discount = value.mrpPaise - value.pricePaise;
  return validSlug(value.slug) &&
    typeof value.name === "string" && typeof value.description === "string" &&
    typeof value.category === "string" && typeof value.sku === "string" &&
    typeof value.shortDescription === "string" &&
    (value.fragranceDetails === null || typeof value.fragranceDetails === "string") &&
    stringArray(value.topNotes) && stringArray(value.heartNotes) && stringArray(value.baseNotes) &&
    typeof value.inStock === "boolean" && value.inStock === (value.inventoryQuantity > 0) &&
    value.discountPaise === discount &&
    BigInt(value.discountPercent) === 100n * BigInt(discount) / BigInt(value.mrpPaise) &&
    isoTimestamp(value.updatedAt) &&
    Array.isArray(value.images) && value.images.every((image: unknown) =>
      record(image) && typeof image.url === "string" && typeof image.alt === "string");
}

function withSafeImages(product: Product, base: string): Product {
  return {
    ...product,
    images: product.images.flatMap((image) => {
      const url = imageUrl(image.url, base);
      return url ? [{ ...image, url }] : [];
    }),
  };
}

function isProductPage(value: unknown): value is ProductPage {
  return record(value) && Array.isArray(value.items) && value.items.every(isProduct) &&
    typeof value.page === "number" && Number.isSafeInteger(value.page) && value.page > 0 &&
    typeof value.pageSize === "number" && Number.isSafeInteger(value.pageSize) && value.pageSize > 0 &&
    typeof value.total === "number" && Number.isSafeInteger(value.total) && value.total >= 0;
}

async function request(path: string, base: string | undefined, signal?: AbortSignal): Promise<unknown> {
  const origin = apiBase(base);
  if (!origin) throw new CatalogError("config");
  try {
    const response = await fetch(`${origin}${path}`, { signal, credentials: "omit", headers: { Accept: "application/json" } });
    if (response.status === 404) throw new CatalogError("not-found");
    if (!response.ok) throw new CatalogError("unavailable");
    return await response.json() as unknown;
  } catch (error) {
    if (error instanceof CatalogError) throw error;
    throw new CatalogError("unavailable");
  }
}

export async function fetchProducts(query: CatalogQuery, base: string | undefined, signal?: AbortSignal): Promise<ProductPage> {
  const params = new URLSearchParams({
    search: query.search, category: query.category, sort: query.sort,
    page: String(query.page), pageSize: String(query.pageSize),
  });
  const data = await request(`/v1/products?${params}`, base, signal);
  if (!isProductPage(data)) throw new CatalogError("unavailable");
  return { ...data, items: data.items.map((item) => withSafeImages(item, apiBase(base)!)) };
}

export async function fetchProduct(slug: string, base: string | undefined, signal?: AbortSignal): Promise<Product> {
  const data = await request(`/v1/products/${encodeURIComponent(slug)}`, base, signal);
  if (!isProduct(data) || data.slug !== slug) throw new CatalogError("unavailable");
  return withSafeImages(data, apiBase(base)!);
}

export function formatPrice(paise: number): string {
  // Integer arithmetic preserves every paise even at the safe-integer limit.
  const amount = BigInt(paise);
  return `₹${new Intl.NumberFormat("en-IN").format(amount / 100n)}.${String(amount % 100n).padStart(2, "0")}`;
}
