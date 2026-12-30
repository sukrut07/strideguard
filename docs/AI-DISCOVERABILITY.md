# AI Discoverability (`/llms.txt`)

## Purpose and Scope

Documents the design, boundaries, and governance of StrideGuard's [`/llms.txt`](../web/src/app/llms.txt/route.ts) endpoint for AI coding assistants and research indexing tools.

## Relevant Implementation Files

- [web/src/app/llms.txt/route.ts](../web/src/app/llms.txt/route.ts)
- [web/src/app/library.ts](../web/src/app/library.ts)
- [web/src/app/sitemap.ts](../web/src/app/sitemap.ts)

## Contents & Policy Boundaries

`/llms.txt` dynamically formats public catalog entries from `web/src/app/library.ts` using `NEXT_PUBLIC_SITE_URL` and includes:

1. **Concise project summary & scope:** Explicitly states StrideGuard is a research prototype for clinician-supervised mobility assessment and carries no diagnostic or regulatory clearance claims.
2. **Intended audience:** Researchers, rehabilitation engineers, and clinicians.
3. **Public guide URLs:** Direct links to `/` , `/testing`, `/documentation`, and public `[topic]` educational guides.
4. **Protocol & methodology references:** Links to CDC STEADI TUG / 30-Second Chair Stand materials and documented pipeline limitations (`docs/CLINICAL-LIMITATIONS.md`).
5. **Privacy & excluded boundaries:** States that live browser camera frames stay on-device, workspace/recording endpoints remain private behind authentication/`noindex`, and experimental ML pipelines are isolated from patient reports.

## What `/llms.txt` Explicitly Excludes

- Zero private workspace routes (`/workspace`, `/live`), API storage URLs, patient identifiers, or internal tokens.
- Zero claims that `/llms.txt` forces AI crawlers to index content or guarantees search ranking placement.

## Verification

- Request `GET /llms.txt` and verify `HTTP 200`, `text/plain` content type, presence of explicit research scope/disclaimer, all public topic guides, and absence of `/workspace` or internal API URLs.

## Related Documentation

- [SEO Architecture](SEO.md)
- [SEO Audit](SEO-AUDIT.md)
- [Content Strategy](CONTENT-STRATEGY.md)
