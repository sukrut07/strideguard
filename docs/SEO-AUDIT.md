# Technical SEO Audit Record

## Purpose and Scope

Summarizes SEO defects identified across StrideGuard's Next.js App Router configuration, metadata templates, crawler routes, and public guides, along with verified fixes.

## Baseline Issues & Verified Fixes

| Issue | Severity | Defect Summary | Fix Applied | Verification Result |
|---|---|---|---|---|
| Legacy `/robot.txt` redirect | P2 | Redundant redirect route `web/src/app/robot.txt/route.ts` competed with canonical `/robots.txt`. | Deleted `/robot.txt` route; standardized on `web/src/app/robots.ts`. | Verified `GET /robot.txt` returns `404` (`noindex`), `GET /robots.txt` returns `200`. |
| Incomplete `/sitemap.xml` coverage | P2 | `/testing` verification page was missing from `web/src/app/sitemap.ts`. | Added `/testing` (`priority: 0.7`) alongside `/` and all 11 topic guides (13 URLs total). | Verified `GET /sitemap.xml` lists `/` , `/testing`, and topic pages cleanly. |
| Missing canonical & JSON-LD on `/testing` | P2 | `/testing` lacked explicit route-specific canonical URL, Open Graph tags, `TechArticle` and `BreadcrumbList` JSON-LD. | Added route metadata, canonical `/testing`, and valid Schema.org JSON-LD. | Verified HTML `<link rel="canonical">` and JSON-LD script tags in rendered `/testing`. |
| Incomplete root `WebSite` JSON-LD | P2 | Root layout lacked structured `WebSite` Schema.org metadata and `/workspace` & `/live` relied only on client `meta` tags. | Added `WebSite` JSON-LD in `layout.tsx`, converted `/live` to `noindex, nofollow` redirect stub, enforced `X-Robots-Tag: noindex, nofollow` in `next.config.mjs`. | Verified HTTP response headers and HTML meta directives via Playwright audit. |
| Case mismatch in external CDC URL & missing `not-found.tsx` / `error.tsx` | P3 | Broken uppercase PDF path case; no dedicated App Router `not-found.tsx` or `error.tsx` boundaries. | Fixed lowercase CDC filename and added accessible `not-found.tsx` (`noindex`) and `error.tsx`. | Verified `/nonexistent-404-page` returns `404` with `noindex`. |
| Unaligned `/llms.txt` scope & stale package metadata | P2 | `/llms.txt` needed clearer scope/privacy boundaries; `web/package.json` used generic name `"web"`. | Updated `/llms.txt` with explicit research boundaries, public links, and limitations; updated `web/package.json` metadata (`strideguard-web`). | Verified `GET /llms.txt` output in Playwright SEO audit. |

## Verification Boundaries

- All local route/header/sitemap/canonical/JSON-LD checks ran against the built Next.js application (`NEXT_PUBLIC_SITE_URL=http://localhost:3000` default).
- Set `NEXT_PUBLIC_SITE_URL` to the verified production HTTPS origin before deployment and validate rich snippets using Schema Markup Validator / Google Search Console after publishing.

## Related Documentation

- [SEO Architecture](SEO.md)
- [AI Discoverability (/llms.txt)](AI-DISCOVERABILITY.md)
- [Content Strategy](CONTENT-STRATEGY.md)
