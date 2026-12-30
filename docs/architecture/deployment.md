# Diagram 12 — Deployment Architecture

**Scope:** Containerized and native deployment topology across reverse proxy TLS termination, Next.js frontend, FastAPI + durable worker backend, and managed Supabase (`compose.yaml`, `backend/Dockerfile`, `web/Dockerfile`).

```mermaid
flowchart LR
  Browser["Clinician / Public Browser"] -->|"HTTPS :443"| Proxy["Reverse Proxy (TLS, HSTS, Request Limits)"]
  Proxy -->|"Public Pages & Workspace UI"| WebSvc["web Container (127.0.0.1:3000, node:24-slim, non-root)"]
  Proxy -->|"Authenticated Clinical API"| ApiSvc["api Container (127.0.0.1:8000, python:3.11-slim, non-root, mem_limit 2g)"]
  ApiSvc -->|"Service Role HTTPS"| Supa["Supabase Cloud (Auth + PostgreSQL + Private Storage)"]
  WebSvc -->|"Public Anon Auth Only"| Supa
```

## Notes
- `compose.yaml` binds both service ports strictly to `127.0.0.1` so only an explicit TLS-terminating reverse proxy exposes traffic externally.
- Both containers run as non-root users (`node` and `stride`), define Docker `HEALTHCHECK` probes (`/health` and `/`), and force `STRIDEGUARD_DEMO_MODE=false` / `NEXT_PUBLIC_DEMO_MODE=false`.
