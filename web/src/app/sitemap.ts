import { site, library } from "./library";

export default function sitemap() {
  return ["", "testing", ...library.map((a) => a[0])].map((path) => ({
    url: site + "/" + path,
    changeFrequency: "weekly" as const,
    priority: path === "" ? 1.0 : path === "documentation" ? 0.9 : 0.7,
  }));
}
