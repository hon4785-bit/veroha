import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { CartLink } from "./cart-context";
import "./catalog.css";

export function CatalogShell({ children }: { children: ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#catalog-main">Skip to content</a>
      <header className="catalog-header">
        <Link href="/" aria-label="VEROHA home">
          <Image src="/brand/veroha-logo.png" alt="VEROHA" width={52} height={52} className="brand-mark" />
        </Link>
        <nav aria-label="Catalog navigation">
          <Link href="/">Our story</Link>
          <a href="/products">Products</a>
          <CartLink />
        </nav>
      </header>
      <main id="catalog-main" className="catalog-main">{children}</main>
    </>
  );
}
