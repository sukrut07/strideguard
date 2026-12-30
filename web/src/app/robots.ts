import type { MetadataRoute } from "next";
import { site } from "./library";

export default function robots(): MetadataRoute.Robots {
  const isPreview = Boolean(
    process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production",
  );
  if (isPreview) {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    };
  }
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/workspace",
          "/profile",
          "/live",
          "/companion",
          "/api/",
          "/login",
          "/signup",
          "/reset",
        ],
      },
    ],
    sitemap: site + "/sitemap.xml",
  };
}
