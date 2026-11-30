import type { Metadata } from "next";
import { createMetadata } from "@/lib/metadata";
import { CatalogShell } from "../catalog-shell";
import { CatalogListing } from "./listing";

const hasSiteOrigin = Boolean(createMetadata(process.env.NEXT_PUBLIC_SITE_URL).metadataBase);
export const metadata: Metadata = {
  title: "Products | VEROHA",
  description: "Explore the VEROHA collection.",
  alternates: hasSiteOrigin ? { canonical: "/products" } : null,
  openGraph: null,
  twitter: null,
};

export default function ProductsPage() {
  return <CatalogShell><CatalogListing /></CatalogShell>;
}
