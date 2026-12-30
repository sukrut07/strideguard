import type { MetadataRoute } from "next";
import { site, library } from "./library";

const LAST_MODIFIED = new Date("2026-12-30T00:00:00.000Z");

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "testing", ...library.map((a) => a[0])].map((path) => ({
    url: site + "/" + path,
    lastModified: LAST_MODIFIED,
    changeFrequency: "weekly",
    priority: path === "" ? 1.0 : path === "documentation" ? 0.9 : 0.7,
  }));
}
