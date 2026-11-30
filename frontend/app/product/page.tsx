import type { Metadata } from "next";
import { CatalogShell } from "../catalog-shell";
import { ProductDetail } from "./product-detail";

// All products share this static shell; it cannot provide per-product metadata.
export const metadata: Metadata = {
  title: "Product | VEROHA",
  description: "Explore a VEROHA product.",
  alternates: null,
  openGraph: null,
  twitter: null,
  robots: { index: false, follow: true },
};

export default function ProductPage() {
  return <CatalogShell><ProductDetail /></CatalogShell>;
}
