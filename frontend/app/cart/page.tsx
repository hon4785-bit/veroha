import type { Metadata } from "next";
import { CatalogShell } from "../catalog-shell";
import { CartPageContent } from "./view";

export const metadata: Metadata = {
  title: "Cart | VEROHA",
  robots: { index: false, follow: false },
  alternates: null,
  openGraph: null,
  twitter: null,
};

export default function CartPage() {
  return <CatalogShell><CartPageContent /></CatalogShell>;
}
