import { site } from "./library";

export default function robots() {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/workspace",
        "/live",
        "/companion",
        "/api/",
        "/login",
        "/signup",
        "/reset",
      ],
    },
    sitemap: site + "/sitemap.xml",
  };
}
