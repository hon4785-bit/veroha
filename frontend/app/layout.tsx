import type { ReactNode } from "react";
import "@fontsource/cormorant-garamond/latin-400.css";
import "@fontsource/cormorant-garamond/latin-400-italic.css";
import "@fontsource/cormorant-garamond/latin-500.css";
import "@fontsource/montserrat/latin-400.css";
import "@fontsource/montserrat/latin-500.css";
import "@fontsource/montserrat/latin-600.css";
import { createMetadata } from "@/lib/metadata";
import { CartProvider } from "./cart-context";
import "./globals.css";

export const metadata = createMetadata(process.env.NEXT_PUBLIC_SITE_URL);

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body><CartProvider>{children}</CartProvider></body>
    </html>
  );
}
