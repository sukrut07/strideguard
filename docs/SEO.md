# Search Engine Optimization (SEO) Architecture & Playbook

## 1. Purpose, Personas & YMYL Research-Integrity Policy

Documents StrideGuard’s technical SEO, content structure, metadata templates, JSON-LD Schema.org governance, crawl boundaries, Core Web Vitals targets, and post-deployment verification workflows across [`web/src/app/`](../web/src/app/).

- **Intended Audience Personas:** Clinical & mobility researchers evaluating standardized Timed Up and Go (TUG) protocols, physiotherapy and rehabilitation students learning gait/chair-stand observation, ergonomics practitioners, and computer-vision engineers studying MediaPipe / ONNX motion-analysis pipelines.
- **Strict YMYL / Research Integrity Rule:** Because health and mobility queries fall under Google’s Your Money Your Life (YMYL) quality guidelines, StrideGuard never targets diagnostic or misleading medical claims (such as *"diagnose scoliosis online"* or *"clinical fall detector"*). All public copy, meta descriptions, and structured data explicitly preserve the **`RESEARCH ONLY`** non-diagnostic boundary and cite primary public protocols (CDC STEADI, Podsiadlo & Richardson 1991).

## 2. Relevant Implementation Files

- [`web/src/app/layout.tsx`](../web/src/app/layout.tsx) — `metadataBase`, `%s | StrideGuard` title template, Open Graph/Twitter defaults, preview `robots: noindex` guard, `WebSite` JSON-LD, optional Search Console verification
- [`web/src/app/page.tsx`](../web/src/app/page.tsx) — Root `/` canonical, `SoftwareApplication`, `Organization`, and `FAQPage` JSON-LD
- [`web/src/app/library.ts`](../web/src/app/library.ts) — Verified `site` origin resolver (`NEXT_PUBLIC_SITE_URL`) and 17 static guide topics
- [`web/src/app/[topic]/page.tsx`](../web/src/app/%5Btopic%5D/page.tsx) — SSG guide metadata, `Article`, `BreadcrumbList`, and `HowTo` JSON-LD (`/camera-setup`, `/timed-up-and-go`)
- [`web/src/app/testing/page.tsx`](../web/src/app/testing/page.tsx) — Evidence page with `TechArticle` and `BreadcrumbList` JSON-LD
- [`web/src/components/JsonLd.tsx`](../web/src/components/JsonLd.tsx) — Reusable `<JsonLd />` renderer escaping `<` (`\u003c`) against script-injection XSS
- [`web/src/app/robots.ts`](../web/src/app/robots.ts) — Typed `MetadataRoute.Robots` generator blocking private/auth routes and disallowing `/` on Vercel preview environments
- [`web/src/app/sitemap.ts`](../web/src/app/sitemap.ts) — Typed `MetadataRoute.Sitemap` listing all 19 canonical public URLs with `lastModified`
- [`web/src/app/llms.txt/route.ts`](../web/src/app/llms.txt/route.ts) — Dynamic plain-text crawler summary for AI assistants and research discovery
- [`web/src/app/opengraph-image.tsx`](../web/src/app/opengraph-image.tsx) — Dynamic `1200x630` PNG social card (file convention used directly; conflicting manual `openGraph.images` arrays are omitted)
- [`web/src/app/manifest.ts`](../web/src/app/manifest.ts) & [`web/src/app/not-found.tsx`](../web/src/app/not-found.tsx) — PWA web manifest & accessible `404` page
- [`web/next.config.mjs`](../web/next.config.mjs) — Enforces `X-Robots-Tag: noindex, nofollow` + `Cache-Control: private, no-store` on protected routes and preview deployments

---

## 3. Search Intent & Keyword Cluster Map

| Keyword Cluster | Secondary / Long-Tail Terms | Search Intent | Target URL | Priority | YMYL Compliance Constraint |
|---|---|---|---|---|---|
| Video gait analysis research | Markerless 2D gait screening prototype, supervised gait comparison | Informational / Tool | `/` | High | Frame as supervised research review, never diagnosis |
| Timed Up and Go protocol | 3 m TUG test setup, CDC STEADI timed up and go phases | Informational | `/timed-up-and-go` | High | Emphasize manual stopwatch + supervisor presence |
| Camera setup for gait analysis | Tripod height ASIS gait video, sagittal vs frontal walking camera | How-To / Technical | `/camera-setup` | High | Specify parallax limits (`3–4 m`, level tripod) |
| Human pose estimation mobility | MediaPipe 33 landmarks rehabilitation, 2D projected knee angle | Informational / Technical | `/pose-estimation` | Medium | Explain monocular 2D vs calibrated 3D depth limits |
| Seated & chair stand protocol | CDC 30-second chair stand test, age 60–94 bands | Informational | `/chair-stand` | Medium | Document arm-use stop rule & manual count verification |
| Walking cadence & asymmetry | Step time variability research, single-side gait comparison | Informational | `/gait-analysis` | Medium | Disclose occlusion, walking-aid, and short-clip limits |
| Rehabilitation follow-up tracking | Longitudinal mobility comparison conditions, repeatable video setup | Informational | `/rehabilitation`, `/parkinsons-follow-up` | Medium | Explicitly prohibit disease progression / diagnosis claims |
| Software benchmarks & limits | Squat classifier held-out F1, optical vs webcam validation boundaries | Technical Verification | `/testing`, `/limitations` | Medium | State unmet release targets & blocked clinical promotion |
| Privacy & on-device processing | Browser pose vs stored recordings, informed consent withdrawal | Trust / Governance | `/privacy`, `/guided-assessments`, `/phone-camera` | High | Distinguish temporary on-device stream from stored server clips |

---

## 4. Route-by-Route Metadata & Indexing Matrix

| Route Pattern | Count | Indexable | Canonical Target | Structured Data (JSON-LD) | HTTP Header / Directive |
|---|---|---|---|---|---|
| `/` | 1 | **Yes** | `/` (`metadataBase`) | `WebSite`, `Organization`, `SoftwareApplication`, `FAQPage` | `200`, production `index, follow` |
| `/testing` | 1 | **Yes** | `/testing` | `TechArticle`, `BreadcrumbList` | `200`, production `index, follow` |
| `/[topic]` (SSG guides in `library.ts`) | 17 | **Yes** | `/<slug>` | `Article`, `BreadcrumbList` (`+ HowTo` on `/camera-setup`, `/timed-up-and-go`) | `200`, SSG static HTML |
| `/workspace` | 1 | **No** | Omitted (`noindex`) | None | `X-Robots-Tag: noindex, nofollow`, `Cache-Control: private, no-store` |
| `/live` | 1 | **No** | Omitted (`noindex`) | None | `X-Robots-Tag: noindex, nofollow`, client redirect to `/workspace#Live-Detection` |
| `/companion` | 1 | **No** | Omitted (`noindex`) | None | `X-Robots-Tag: noindex, nofollow`, `<meta name="referrer" content="no-referrer">` |
| `/login`, `/signup`, `/reset` | 3 | **No** | Omitted (`noindex`) | None | `X-Robots-Tag: noindex, nofollow`, `robots: { index: false }` |
| `/api/*` | Dynamic | **No** | N/A | None | `X-Robots-Tag: noindex, nofollow`, `Cache-Control: private, no-store` |
| Preview deployments (`VERCEL_ENV !== 'production'`) | All | **No** | N/A | Retained only in markup | Global `X-Robots-Tag: noindex, nofollow` + `/robots.txt` `Disallow: /` |
| Unknown URLs / `/robot.txt` | N/A | **No** | Omitted | None | Custom accessible `not-found.tsx` (`404`) |

> **All 17 `/[topic]` routes included in `/sitemap.xml`:** `guided-assessments`, `phone-camera`, `privacy`, `posture-analysis`, `fitness`, `exercises`, `documentation`, `pose-estimation`, `functional-mobility`, `limitations`, `camera-setup`, `chair-stand`, `parkinsons-follow-up`, `gait-analysis`, `timed-up-and-go`, `rehabilitation`, `methodology` (plus `/` and `/testing` = **19 total URLs**).

---

## 5. Metadata, Social Cards & JSON-LD Rules

1. **Canonical Origin Policy (`metadataBase`):** Always derived from `process.env.NEXT_PUBLIC_SITE_URL` (`https://strideguard-gewx.vercel.app` in production, `http://localhost:3000` locally) inside [`library.ts`](../web/src/app/library.ts). Prevents `www`/non-`www`, trailing slash, and Vercel preview URL cannibalization.
2. **Titles & Descriptions:** Root uses `template: "%s | StrideGuard"`; descriptions remain concise (`120–160` chars), topic-specific, and free of keyword stuffing.
3. **Colocated Open Graph Images:** Using [`opengraph-image.tsx`](../web/src/app/opengraph-image.tsx) (`1200x630` PNG) automatically binds `og:image` and `twitter:image`; individual route metadata intentionally omits manual `openGraph.images` / `twitter.images` to avoid duplicate/stale URL overrides.
4. **JSON-LD Integrity:** Every Schema.org payload renders through `<JsonLd />` escaping `<` as `\u003c`. Never inject fabricated `AggregateRating`, fake reviews, medical credentials, or diagnostic `MedicalCondition` claims.

---

## 6. Crawlability, Sitemaps & AI Discovery (`/llms.txt`)

- **`/robots.txt` (`app/robots.ts`):** Uses Next.js `MetadataRoute.Robots`. Disallows `/workspace`, `/live`, `/companion`, `/api/`, `/login`, `/signup`, `/reset` in production while advertising `Sitemap: <origin>/sitemap.xml`; automatically blocks the entire origin (`Disallow: /`) when `VERCEL_ENV !== "production"`. Note that `robots.txt` manages crawl budget only—access control is enforced separately via Supabase Auth, FastAPI JWT/clinician gates, and `X-Robots-Tag: noindex, nofollow`.
- **`/sitemap.xml` (`app/sitemap.ts`):** Uses `MetadataRoute.Sitemap` outputting strictly the 19 `200 OK` public indexable pages with stable `lastModified`, `changeFrequency: "weekly"`, and balanced priorities (`1.0` root, `0.9` `/documentation`, `0.7` remaining topics).
- **`/llms.txt` (`app/llms.txt/route.ts`):** Plain-text summary exposing public guides, CDC primary protocol links, explicit research-only limitations, and non-indexing rules.

---

## 7. Core Web Vitals & Performance Budget

Targets for real-user p75 field performance on public pages (`/` and `/[topic]`):

| Metric | Target (p75 Field) | Enforcement in `web/` |
|---|---|---|
| **LCP (Largest Contentful Paint)** | **`<= 2.5 s`** | Priority hero media sizing, SSG HTML prerendering on `/` and all `/[topic]` routes, `@fontsource-variable` preloaded fonts |
| **INP (Interaction to Next Paint)** | **`<= 200 ms`** | Push `"use client"` strictly to interactive leaves; dynamically import MediaPipe WASM & Recharts bundles inside `/workspace` (`next/dynamic`) so landing guides stay lightweight |
| **CLS (Cumulative Layout Shift)** | **`<= 0.1`** | Explicit `width`/`height` dimensions on `<Image />` assets, SVG charts, and reserved container heights |
| **TTFB (Time to First Byte)** | **`< 600 ms`** | Static/SSG edge caching on public pages while API/auth routes enforce `Cache-Control: private, no-store` |

---

## 8. On-Page Semantics, Accessibility & Internal Linking

- Every public page preserves a single semantic `<h1>` followed sequentially by `<h2>` and `<h3>` headings within semantic `<header>`, `<nav>`, `<main id="main">`, and `<footer>` landmarks.
- Interactive vector charts expose accessible text equivalents (`role="img"` + descriptive `aria-label` in [`conditions.tsx`](../web/src/app/conditions.tsx)); decorative illustrations keep `alt=""` while meaningful team/product visuals carry concise descriptive `alt` text.
- Internal links connect `/` tiles, workflow cards, and walkthrough steps directly to `/timed-up-and-go`, `/camera-setup`, `/pose-estimation`, `/gait-analysis`, `/limitations`, `/testing`, and `/documentation` with zero orphan public pages.

---

## 9. Post-Deployment Operations & Custom Domain Checklist

1. **Google Search Console & Bing Webmaster Tools:** Set `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` in Vercel production environment variables (or configure DNS TXT), verify ownership for `https://strideguard-gewx.vercel.app`, and submit `https://strideguard-gewx.vercel.app/sitemap.xml`.
2. **Rich Results & Schema Audit:** Run Google Rich Results Test and Schema Markup Validator against `/`, `/camera-setup`, `/timed-up-and-go`, and `/testing` to verify zero errors on `SoftwareApplication`, `FAQPage`, `HowTo`, `Article`, `TechArticle`, and `BreadcrumbList`.
3. **Mobile-First PageSpeed & CI Spot Checks:** Inspect CrUX / PageSpeed Insights mobile metrics quarterly against p75 targets (`LCP <= 2.5 s`, `INP <= 200 ms`, `CLS <= 0.1`) alongside local Playwright + `@axe-core/playwright` audits.
4. **Custom Domain Migration Checklist:** Update `NEXT_PUBLIC_SITE_URL` and `WEB_ORIGIN` in Vercel, add `301` domain redirects on the legacy host, confirm canonical `<link>` + `/sitemap.xml` + `/robots.txt` + `/llms.txt` reflect the new HTTPS origin, and update Supabase Auth allowed redirect URLs (`/login`, `/workspace`, `/reset`).

## Related Documentation

- [SEO Audit Record](SEO-AUDIT.md)
- [Content Strategy](CONTENT-STRATEGY.md)
- [AI Discoverability (/llms.txt)](AI-DISCOVERABILITY.md)
- [SEO Architecture Diagram](architecture/seo-architecture.md)
