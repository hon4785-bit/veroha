"use client";

import { useEffect, useState } from "react";
import { CatalogError, catalogHref, fetchProducts, productHref, readCatalogQuery } from "@/lib/catalog";
import type { CatalogQuery, ProductPage } from "@/lib/catalog";
import { ProductPricing } from "../product-pricing";

type State =
  | { status: "loading" }
  | { status: "error"; kind: CatalogError["kind"] }
  | { status: "ready"; query: CatalogQuery; data: ProductPage };

export function CatalogListing() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const query = readCatalogQuery(new URLSearchParams(window.location.search));
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    let active = true;
    fetchProducts(query, process.env.NEXT_PUBLIC_API_BASE_URL, controller.signal)
      .then((data) => { if (active) setState({ status: "ready", query, data }); })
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
      <p className="eyebrow dark-eyebrow">VEROHA</p>
      <h1>Products</h1>
      {state.status === "loading" && <p role="status">Loading products…</p>}
      {state.status === "error" && (
        <div role="alert" className="catalog-message">
          <p>{state.kind === "config" ? "The catalog is not configured yet." : "Products are unavailable right now. Please try again."}</p>
          {state.kind !== "config" && <button type="button" onClick={retry}>Try again</button>}
        </div>
      )}
      {state.status === "ready" && <ListingResults query={state.query} data={state.data} />}
    </>
  );
}

export function ListingResults({ query, data }: { query: CatalogQuery; data: ProductPage }) {
  const lastPage = Math.ceil(data.total / data.pageSize);
  return (
    <>
      <form className="catalog-filters" action="/products" method="get">
        <label>Search<input type="search" name="search" maxLength={120} defaultValue={query.search} /></label>
        <label>Category<input type="text" name="category" maxLength={100} defaultValue={query.category} /></label>
        <label>Sort
          <select name="sort" defaultValue={query.sort}>
            <option value="newest">Newest</option>
            <option value="name-asc">Name: A–Z</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
          </select>
        </label>
        <input type="hidden" name="pageSize" value={query.pageSize} />
        <button type="submit">Apply</button>
      </form>
      <p className="catalog-count" role="status">{data.total} {data.total === 1 ? "product" : "products"}</p>
      {data.items.length === 0 ? (
        <p>No products found. Try another search or category.</p>
      ) : (
        <ul className="product-grid">
          {data.items.map((product) => (
            <li key={product.slug}>
              <a href={productHref(product.slug)} className="product-card">
                {product.images[0] ? (
                  // Remote catalog images are supplied by the API; Next image optimization is unavailable in static export.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={product.images[0].url} alt={product.images[0].alt} loading="lazy" />
                ) : <span className="image-placeholder">No image available</span>}
                <span className="product-category">{product.category}</span>
                <span className="product-name">{product.name}</span>
                {product.shortDescription.trim() && <span className="product-summary">{product.shortDescription}</span>}
                <ProductPricing product={product} />
              </a>
            </li>
          ))}
        </ul>
      )}
      {(data.page > 1 || data.page < lastPage) && (
        <nav aria-label="Product pages" className="catalog-pagination">
          {data.page > 1 && <a href={catalogHref(query, data.page - 1)}>Previous</a>}
          <span>Page {data.page}{lastPage > 0 ? ` of ${lastPage}` : ""}</span>
          {data.page < lastPage && <a href={catalogHref(query, data.page + 1)}>Next</a>}
        </nav>
      )}
    </>
  );
}
