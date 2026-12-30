# Search Engine Optimization (SEO) Architecture

## Purpose and Scope

Documents technical SEO metadata, canonical URL policies, structured data (JSON-LD), crawler directives, indexing boundaries, and verification for StrideGuard.

## Relevant Implementation Files

- [web/src/app/layout.tsx](../web/src/app/layout.tsx)
- [web/src/app/page.tsx](../web/src/app/page.tsx)
- [web/src/app/library.ts](../web/src/app/library.ts)
- [web/src/app/[topic]/page.tsx](../web/src/app/[topic]/page.tsx)
- [web/src/app/testing/page.tsx](../web/src/app/testing/page.tsx)
- [web/src/app/robots.ts](../web/src/app/robots.ts)
- [web/src/app/sitemap.ts](../web/src/app/sitemap.ts)
- [web/src/app/llms.txt/route.ts](../web/src/app/llms.txt/route.ts)
- [web/src/app/opengraph-image.tsx](../web/src/app/opengraph-image.tsx)
- [web/src/app/not-found.tsx](../web/src/app/not-found.tsx)
- [web/next.config.mjs](../web/next.config.mjs)

## Route-by-Route Metadata & Indexing Matrix

| Route | Indexable | Canonical | Structured Data (JSON-LD) | HTTP Header / Meta Directives |
|---|---|---|---|---|
| `/` | Yes | `NEXT_PUBLIC_SITE_URL/` (via `metadataBase`) | `WebSite`, `SoftwareApplication` | `200`, Open Graph + Twitter summary card |
| `/testing` | Yes | `/testing` | `TechArticle`, `BreadcrumbList` | `200`, dynamic title & description |
| `/[topic]` (11 SSG guides) | Yes | `/<slug>` | `Article`, `BreadcrumbList` | `200`, dynamic title & description |
| `/workspace` | **No** | Omitted (`noindex`) | None | `X-Robots-Tag: noindex, nofollow`, `<meta name="robots" content="noindex, nofollow">` |
| `/live` | **No** | Omitted (`noindex`) | None | `X-Robots-Tag: noindex, nofollow`, client redirect to `/workspace#Live-Detection` |
| `/sitemap.xml` | Utility | N/A | N/A | Lists `/`, `/testing`, and all 11 topic slugs (13 URLs) |
| `/robots.txt` | Utility | N/A | N/A | `Allow: /`, `Disallow: /workspace`, `Disallow: /live`, `Sitemap:` |
| `/robot.txt` (legacy typo) | Gone | N/A | N/A | Returns `404` (`noindex`); removed redundant redirect |
| `/llms.txt` | Utility | N/A | N/A | Plain-text public project summary, guide links, limitations |
| Unknown routes | **No** | Omitted | None | `not-found.tsx` returns HTTP `404` with `noindex` |

## Crawl vs Authentication Policy

`robots.txt` directives (`Disallow: /workspace`, `Disallow: /live`) are crawl-budget guidance only — never an authentication boundary. Protected clinician workflows enforce `X-Robots-Tag: noindex, nofollow`, `Cache-Control: no-store` on API responses, and fail-closed Supabase Auth + verified `clinicians` lookup in hosted deployments.

## Canonical Origin Governance

All canonical links, Open Graph URLs, sitemap `<loc>` entries, and `robots.txt` `Sitemap:` links derive from `NEXT_PUBLIC_SITE_URL` (`http://localhost:3000` locally by default). Never hardcode an unverified domain in source control; set `NEXT_PUBLIC_SITE_URL` to the verified production HTTPS origin at build/deploy time.

## Verification & Maintenance Checklist

1. Build `web` cleanly and confirm static generation covers `/`, `/testing`, and all `/[topic]` pages.
2. Verify `/sitemap.xml` enumerates every public indexable route without `/workspace` or `/live`.
3. Confirm `/workspace` and `/live` emit `X-Robots-Tag: noindex, nofollow`.
4. Validate JSON-LD scripts serialize valid Schema.org types without fabricated review ratings, clinical certifications, or fake institutions.

## Related Documentation

- [SEO Audit Record](SEO-AUDIT.md)
- [Content Strategy](CONTENT-STRATEGY.md)
- [AI Discoverability (/llms.txt)](AI-DISCOVERABILITY.md)
- [SEO Architecture Diagram](architecture/seo-architecture.md)
