import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rawApi = process.env.NEXT_PUBLIC_API || "";
const apiOrigin = /^https?:\/\//i.test(rawApi) ? rawApi : "";
const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL || "";

const connectSources = [
  "'self'",
  ...(apiOrigin ? [apiOrigin] : []),
  ...(supabaseOrigin ? [supabaseOrigin] : []),
  ...(process.env.NODE_ENV !== "production"
    ? ["http://localhost:8000", "http://127.0.0.1:8000", "ws://localhost:3000"]
    : []),
].join(" ");

const mediaSources = [
  "'self'",
  "blob:",
  "mediastream:",
  ...(apiOrigin ? [apiOrigin] : []),
].join(" ");

const csp = [
  "default-src 'self'",
  // Next's development bundle evaluates source maps during hydration.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  `media-src ${mediaSources}`,
  `connect-src ${connectSources}`,
  "worker-src 'self' blob:",
  "font-src 'self' data:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

/** @type {import('next').NextConfig} */
const isPreview = Boolean(
  process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production",
);

const nextConfig = {
  // The Services router serves public assets but returns 404 for /_next/image.
  images: { unoptimized: true },
  outputFileTracingRoot: path.resolve(__dirname, ".."),
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(self), geolocation=()",
          },
          ...(isPreview
            ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
            : []),
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      {
        source: "/workspace/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      {
        source: "/live/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      {
        source: "/(companion|login|signup|reset|profile)/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
    ];
  },
};

export default nextConfig;
