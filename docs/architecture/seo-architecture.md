# Diagram 14 — SEO Route & Indexing Architecture

**Scope:** Separation of crawlable, indexable educational/evidence routes from private, `noindex`-protected workspace, auth, and live studio routes (`web/src/app/`).

```mermaid
flowchart TD
  Robots["/robots.txt (Environment-Aware Allow / Preview Disallow + Sitemap)"] --> Indexable
  Sitemap["/sitemap.xml (/, /testing, 17 /[topic] SSG Guides)"] --> Indexable
  LLMs["/llms.txt (Public Scope, Guides, CDC Links, Private Boundaries)"] --> Indexable

  subgraph Indexable["Indexable Public Routes (Canonical + XSS-Safe JSON-LD + Colocated OG PNG)"]
    Home["/ (WebSite + Organization + SoftwareApplication + FAQPage)"]
    Testing["/testing (TechArticle + BreadcrumbList)"]
    Guides["/[topic] 17 SSG Guides (Article + BreadcrumbList + HowTo Guides)"]
  end

  subgraph Excluded["Protected / Auth / Utility Routes (noindex, nofollow + X-Robots-Tag)"]
    Workspace["/workspace & /api/* (Auth Boundary + private, no-store)"]
    AuthRoutes["/login, /signup, /reset, /companion (noindex, no-referrer)"]
    LiveStub["/live (Server noindex + Client Hash Redirect)"]
    NotFound["/404 Custom NotFound & Error Boundary"]
  end
```

*Crawler governance topology separating all 19 canonical public routes from `noindex, nofollow` workspace, authentication, pairing, and API routes.*
