import { site } from "./library";
export default function robots() {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/workspace", "/live", "/api/"],
    },
    sitemap: site + "/sitemap.xml",
  };
}
