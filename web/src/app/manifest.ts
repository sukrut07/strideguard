import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "StrideGuard · Mobility assessment",
    short_name: "StrideGuard",
    start_url: "/",
    display: "standalone",
    theme_color: "#07121f",
    background_color: "#07121f",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
