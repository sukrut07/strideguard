# StrideGuard Frontend (`web/`)

Next.js `16.5.3` (App Router, React `19.3`, TypeScript `6.0`) web application serving public mobility education guides, browser MediaPipe live pose detection, peer phone camera pairing, and the clinician assessment workspace.

> **Research Notice:** Experimental ML outputs and camera estimations remain research-only and never constitute a medical diagnosis ([Clinical Limitations](../docs/CLINICAL-LIMITATIONS.md)).

## Route Map (Public vs. Non-Indexable)

| Route Pattern | Access & Visibility | SEO Directive | Purpose |
|---|---|---|---|
| `/` | Public | `index, follow` | Landing overview, 3D gait preview, walkthrough, FAQ |
| `/[topic]` (17 SSG slugs) | Public (`library.ts`) | `index, follow` | Guided movement, TUG, chair stand, camera setup, limitations, methodology docs |
| `/testing` | Public | `index, follow` | Published references & honest research benchmark status |
| `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest`, `/opengraph-image`, `/llms.txt` | Public utilities | Crawl / preview metadata | Environment-aware crawler directives, public sitemap, OG PNG, AI crawler overview |
| `/workspace`, `/live`, `/companion` | Protected / tool | `noindex, nofollow` + `private, no-store` | Clinician dashboard, redirect stub to `/workspace#Live-Detection`, QR phone camera |
| `/login`, `/signup`, `/reset` | Auth utility | `noindex, nofollow` + `private, no-store` | Supabase password & Google OAuth login, signup, recovery |
| `/api/[...path]` | Same-origin proxy | `noindex, nofollow` + `private, no-store` | Proxies browser `/api/*` calls to internal `BACKEND_URL` Vercel service binding |

## Key Directories & SEO Files

- `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/[topic]/page.tsx`, `src/app/testing/page.tsx` — metadata, canonical URLs, XSS-escaped JSON-LD (`src/components/JsonLd.tsx`).
- `src/app/robots.ts`, `src/app/sitemap.ts`, `src/app/opengraph-image.tsx`, `src/app/manifest.ts`, `src/app/llms.txt/route.ts` — App Router crawler & social card endpoints (preview builds force `noindex`).
- `src/app/workspace/` — patient intake (`mobility.tsx`), assessment recording & direct signed Supabase upload (`capture.tsx`), report viewer (`report.tsx`), QR pairing (`pair.tsx`), guided portals (`guided.tsx`), live MediaPipe detector (`detector.ts`).
- `next.config.mjs` — CSP (`script-src` / `wasm-unsafe-eval`, `connect-src` for Supabase direct upload), `X-Robots-Tag`, `Cache-Control`.

## Commands

```sh
npm ci --prefix web
npm run assets --prefix web         # Copies MediaPipe WASM & data/pose.task into web/public/vision/
npm run lint --prefix web           # ESLint
npm run typecheck --prefix web      # tsc --noEmit
npm run test:unit --prefix web      # engine, network, and optical ONNX parity specs
npm run build --prefix web          # Production build (webpack)
```

- Set `NEXT_PUBLIC_SITE_URL` cleanly (`https://strideguard-gewx.vercel.app` in production) and keep `NEXT_PUBLIC_API` empty to route via same-origin `/api/*` and Vercel’s `BACKEND_URL` binding.
- See [docs/SEO.md](../docs/SEO.md) and [docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md) for Core Web Vitals targets and full env configuration.
