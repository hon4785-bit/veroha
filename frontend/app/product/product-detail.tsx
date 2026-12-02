"use client";

import { useEffect, useState } from "react";
import { CatalogError, detailSlug, fetchProduct } from "@/lib/catalog";
import type { Product } from "@/lib/catalog";
import { ProductPricing } from "../product-pricing";
import { cartErrorMessage, useCart } from "../cart-context";

type State =
  | { status: "loading" }
  | { status: "missing-slug" }
  | { status: "error"; kind: CatalogError["kind"] }
  | { status: "ready"; product: Product };

export function ProductDetail() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const slug = detailSlug(window.location.pathname, window.location.search);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    let active = true;
    const result = slug
      ? fetchProduct(slug, process.env.NEXT_PUBLIC_API_BASE_URL, controller.signal).then((product): State => ({ status: "ready", product }))
      : Promise.resolve<State>({ status: "missing-slug" });
    result.then((next) => { if (active) setState(next); })
      .catch((error: unknown) => {
        if (active) setState({ status: "error", kind: error instanceof CatalogError ? error.kind : "unavailable" });
      })
      .finally(() => window.clearTimeout(timeout));
    return () => { active = false; controller.abort(); window.clearTimeout(timeout); };
  }, [attempt]);

  function retry() {
    setState({ status: "loading" });
    setAttempt((value) => value + 1);
  }

  return (
    <>
      <a href="/products" className="back-link">← All products</a>
      {state.status === "loading" && <p role="status">Loading product…</p>}
      {state.status === "missing-slug" && <div role="alert"><h1>Product not specified</h1><p>Choose a product from the collection.</p></div>}
      {state.status === "error" && (
        <div role="alert">
          <h1>{state.kind === "not-found" ? "Product not found" : "Product unavailable"}</h1>
          <p>{state.kind === "config" ? "The catalog is not configured yet." : state.kind === "not-found" ? "This product could not be found." : "Please try again."}</p>
          {state.kind === "unavailable" && <button type="button" onClick={retry}>Try again</button>}
        </div>
      )}
      {state.status === "ready" && <ProductContent product={state.product} />}
    </>
  );
}

export function ProductContent({ product }: { product: Product }) {
  const [selected, setSelected] = useState(0);
  const [added, setAdded] = useState(false);
  const cart = useCart();
  const image = product.images[selected];
  return (
    <article className="product-detail">
      <div className="product-gallery">
        {image ? (
          // Static export cannot optimize arbitrary API-provided remote images.
          // eslint-disable-next-line @next/next/no-img-element
          <img className="gallery-main" src={image.url} alt={image.alt} />
        ) : <span className="image-placeholder">No image available</span>}
        {product.images.length > 1 && (
          <div className="gallery-thumbnails" role="group" aria-label="Product images">
            {product.images.map((item, index) => (
              <button type="button" key={`${item.url}-${index}`} onClick={() => setSelected(index)}
                aria-label={`View image ${index + 1}`} aria-pressed={selected === index}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.url} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        )}
      </div>
      <div>
        <p className="eyebrow dark-eyebrow">{product.category}</p>
        <h1>{product.name}</h1>
        <p className="product-sku">SKU: {product.sku}</p>
        <ProductPricing product={product} />
        {cart.enabled && (
          <div className="cart-action">
            <button type="button" disabled={!product.inStock || cart.busy || cart.loading}
              onClick={() => { setAdded(false); void cart.add(product.slug).then(setAdded); }}>
              Add to cart
            </button>
            <p role="status">{cart.error ? cartErrorMessage(cart.error) : added ? "Added to cart." : ""}</p>
          </div>
        )}
        {product.shortDescription.trim() && <p className="detail-description">{product.shortDescription}</p>}
        {product.description.trim() && <p className="detail-description">{product.description}</p>}
        {product.fragranceDetails?.trim() && (
          <section className="product-details">
            <h2>Fragrance details</h2>
            <p className="detail-description">{product.fragranceDetails}</p>
          </section>
        )}
        {([
          ["Top notes", product.topNotes],
          ["Heart notes", product.heartNotes],
          ["Base notes", product.baseNotes],
        ] as const).map(([label, notes]) => {
          const present = notes.filter((note) => note.trim());
          return present.length > 0 && (
            <section className="product-details" key={label}>
              <h2>{label}</h2>
              <ul>{present.map((note, index) => <li key={`${note}-${index}`}>{note}</li>)}</ul>
            </section>
          );
        })}
      </div>
    </article>
  );
}
