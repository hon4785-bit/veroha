import { formatPrice } from "@/lib/catalog";
import type { Product } from "@/lib/catalog";

export function ProductPricing({ product }: { product: Product }) {
  return (
    <span className="product-pricing">
      <span>Price: {formatPrice(product.pricePaise)}</span>
      <span>MRP: {product.discountPaise > 0 ? <s>{formatPrice(product.mrpPaise)}</s> : formatPrice(product.mrpPaise)}</span>
      {product.discountPaise > 0 && (
        <span>Save {formatPrice(product.discountPaise)}{product.discountPercent > 0 ? ` (${product.discountPercent}% off)` : ""}</span>
      )}
      <span>{product.inStock ? "In stock" : "Out of stock"}</span>
    </span>
  );
}
