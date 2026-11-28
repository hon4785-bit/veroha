import type { Metadata } from "next";

const title = "VEROHA | The Origin, Illuminated";
const description =
  "Indian heritage with French elegance. Discover VEROHA, rooted in Kannauj and refined in France.";

// A public, verified origin is required before emitting absolute canonical URLs.
export function createMetadata(siteUrl?: string): Metadata {
  let origin: URL | undefined;
  if (siteUrl) {
    try {
      const candidate = new URL(siteUrl);
      if (
        candidate.protocol === "https:" &&
        !candidate.username &&
        !candidate.password &&
        candidate.pathname === "/" &&
        !candidate.search &&
        !candidate.hash
      ) {
        origin = candidate;
      }
    } catch {
      // Leave canonical and share URLs unset until a valid origin is configured.
    }
  }

  return {
    title,
    description,
    ...(origin && {
      metadataBase: origin,
      alternates: { canonical: "/" },
    }),
    openGraph: {
      type: "website",
      title,
      description,
      siteName: "VEROHA",
      ...(origin && { url: "/" }),
    },
    twitter: { card: "summary", title, description },
  };
}
