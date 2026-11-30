"use client";

import { formatPrice, productHref } from "@/lib/catalog";
import { cartErrorMessage, useCart } from "../cart-context";

export function CartPageContent() {
  const { enabled, loading, busy, cart, error, refresh, changeQuantity } = useCart();

  return (
    <>
      <a href="/products" className="back-link">← All products</a>
      <h1>Cart</h1>
      {!enabled && <p>The cart is not available yet.</p>}
      {enabled && loading && <p role="status">Loading cart…</p>}
      {enabled && error && (
        <div role="alert">
          <p>{cartErrorMessage(error)}</p>
          <button type="button" disabled={busy || loading} onClick={() => void refresh()}>Refresh cart</button>
        </div>
      )}
      {enabled && !loading && !error && !cart?.items.length && <p>Your cart is empty.</p>}
      {enabled && cart && cart.items.length > 0 && (
        <>
          <ul className="cart-items">
            {cart.items.map((item) => (
              <li key={item.slug}>
                <h2><a href={productHref(item.slug)}>{item.name}</a></h2>
                <p>SKU: {item.sku}</p>
                <p>{formatPrice(item.unitPricePaise)} each · {formatPrice(item.lineSubtotalPaise)} total</p>
                {item.availability !== "available" && (
                  <p role="status">{item.availability === "inactive" ? "This product is no longer available." : "This quantity is no longer in stock."}</p>
                )}
                <div className="cart-quantity">
                  <button type="button" aria-label={`Decrease ${item.name} quantity`} disabled={busy || loading || item.quantity <= 1}
                    onClick={() => void changeQuantity(item.slug, -1)}>−</button>
                  <span aria-label={`Quantity: ${item.quantity}`}>{item.quantity}</span>
                  <button type="button" aria-label={`Increase ${item.name} quantity`} disabled={busy || loading || item.quantity >= 99 || item.availability !== "available"}
                    onClick={() => void changeQuantity(item.slug, 1)}>+</button>
                  <button type="button" disabled={busy || loading} onClick={() => void changeQuantity(item.slug, null)}>
                    Remove <span className="sr-only">{item.name}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <section aria-label="Cart summary" className="cart-summary">
            <p>Subtotal: {formatPrice(cart.subtotalPaise)}</p>
            <p>Discount: {formatPrice(cart.discountPaise)}</p>
            <p>Merchandise total: {formatPrice(cart.merchandiseTotalPaise)}</p>
            <p>Tax, shipping and checkout are not included.</p>
            {!cart.allItemsAvailable && <p>Review unavailable items before checkout.</p>}
          </section>
        </>
      )}
    </>
  );
}
