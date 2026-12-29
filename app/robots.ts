import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

// Public pages may be crawled; the signed-in app and auth plumbing may not.
export default function robots(): MetadataRoute.Robots {
  const origin = siteUrl().origin;
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/login", "/signup", "/privacy", "/terms", "/contact"],
        disallow: ["/notes", "/reset-password", "/forgot-password", "/auth/"],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
