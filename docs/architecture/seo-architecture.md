# Diagram 14 — SEO Route & Indexing Architecture

**Scope:** Separation of crawlable, indexable educational/evidence routes from private, `noindex`-protected workspace and live studio routes (`web/src/app/`).

```mermaid
flowchart TD
  Robots["/robots.txt (Allow /, Disallow /workspace & /live, Sitemap link)"] --> Indexable
  Sitemap["/sitemap.xml (/, /testing, 11 /topic SSG guides)"] --> Indexable
  LLMs["/llms.txt (Public scope, guides, CDC references, private boundaries)"] --> Indexable

  subgraph Indexable["Indexable Public Routes (Canonical + JSON-LD + OG)"]
    Home["/ (WebSite + SoftwareApplication)"]
    Testing["/testing (TechArticle + BreadcrumbList)"]
    Guides["/[topic] 11 SSG Guides (Article + BreadcrumbList)"]
  end

  subgraph Excluded["Protected / Utility Routes (noindex, nofollow + X-Robots-Tag)"]
    Workspace["/workspace (Auth Boundary + no-store)"]
    LiveStub["/live (Server noindex + Client Hash Redirect)"]
    NotFound["/404 Custom NotFound & Error Boundary"]
  end
```
