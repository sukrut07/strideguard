import { site } from "./library";

export default function robots() {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/workspace", "/live"],
    },
    sitemap: site + "/sitemap.xml",
  };
}
