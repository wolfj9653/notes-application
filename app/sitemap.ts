import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

// Only the public pages. "/" redirects to the signed-in app, so it is left out.
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteUrl().origin;
  const paths = ["/login", "/signup", "/privacy", "/terms", "/contact"];
  return paths.map((path) => ({
    url: `${origin}${path}`,
    changeFrequency: path === "/login" || path === "/signup" ? "monthly" : "yearly",
    priority: path === "/login" ? 1 : path === "/signup" ? 0.8 : 0.3,
  }));
}
