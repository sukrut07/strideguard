import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "StrideGuard · Mobility assessment",
    short_name: "StrideGuard",
    start_url: "/",
    display: "standalone",
    theme_color: "#07121f",
    background_color: "#07121f",
    icons: [192, 512].map((size) => ({
      src: `/strideguard-${size}.png`,
      sizes: `${size}x${size}`,
      type: "image/png",
    })),
  };
}
