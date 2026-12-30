# Deployment & Operations Guide

## Purpose and Scope

Provides concrete environment variable configuration, Docker Compose topology, security header rules, reverse-proxy requirements, and rollback procedures for StrideGuard.

## Relevant Implementation Files

- [.env.example](../.env.example)
- [vercel.json](../vercel.json)
- [compose.yaml](../compose.yaml)
- [backend/Dockerfile](../backend/Dockerfile)
- [web/Dockerfile](../web/Dockerfile)
- [web/next.config.mjs](../web/next.config.mjs)
- [RELEASE.md](RELEASE.md)

## Environment Variable Reference

| Variable | Default (`.env.example`) | Purpose |
|---|---|---|
| `REQUIRE_CONFIRMED_EMAIL` | `true` | Requires confirmed Supabase email before clinical verification passes. |
| `STRIDEGUARD_ENV` | `development` | `development` or `production`. Production disables implicit demo fallbacks. |
| `STRIDEGUARD_DEMO_MODE` | `false` | Set `true` only on trusted loopback development setups alongside `STRIDEGUARD_ENV=development`. |
| `SUPABASE_URL` | `""` | Server-side Supabase HTTPS URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | `""` | Server-only Postgres/Storage privilege key. Never expose to frontend. |
| `NEXT_PUBLIC_SUPABASE_URL` | `""` | Public Supabase project URL for browser sign-in. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `""` | Public anon key for browser JWT authentication (RLS read-only). |
| `NEXT_PUBLIC_DEMO_MODE` | `false` | Build-time flag enabling loopback demo UI when `"true"`. Keep `"false"` in hosted builds. |
| `NEXT_PUBLIC_API` | `""` | Leave empty for same-origin `/api` proxy backed by Vercel's `BACKEND_URL` service binding (or set `http://localhost:8000` for split-origin local/Docker runs). |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | Canonical web origin without trailing slash (`https://strideguard-gewx.vercel.app` in production). |
| `WEB_ORIGIN` | `http://localhost:3000` | Allowed CORS & boundary origin (`https://strideguard-gewx.vercel.app` in production). |
| `NEXT_PUBLIC_ALLOW_SIGNUP` | `true` | Shows self-service registration and professional detail request controls on `/signup`. |
| `REQUIRE_CLINICIAN_ROLE` | `false` | Additional explicit clinician check toggle (hosted clinical gates enforce `public.clinicians` / verified server metadata). |
| `MEDIA_TOKEN_SECRET` | `""` | HMAC signing secret for `playback_token` URLs (set explicitly across production workers). |
| `OLLAMA_URL` | `http://127.0.0.1:11434/api/chat` | Local Ollama endpoint for loopback `/coach` routing. |
| `OLLAMA_MODEL` | `qwen2.5:0.5b` | Local Ollama model tag. |
| `MAX_CONCURRENT_JOBS` | `1` | `ThreadPoolExecutor` concurrency bound in `backend/jobs.py`. |
| `JOB_TIMEOUT_SECONDS` | `180` | Maximum duration for a single video inference job before terminal timeout failure. |
| `RETENTION_DAYS` | `0` | Default positive retention window written to `retention_until` when configured (`> 0`). |
| `STUN_URL`, `TURN_URL`, `TURN_SHARED_SECRET` | `""` | Optional server-side WebRTC ICE/TURN REST credentials for `/companion` phone pairing. |

## Vercel Multi-Service Deployment

- [vercel.json](../vercel.json) defines two services: `web` (`root: "web"`, `framework: "nextjs"`, binding `BACKEND_URL` to `backend`) and internal `backend` (`root: "backend"`, `framework: "fastapi"`, `entrypoint: "main:app"`).
- Top-level `rewrites` route `/(.*)` to `web`, keeping `backend` internal and proxying `/api/*` via [web/src/app/api/[...path]/route.ts](../web/src/app/api/%5B...path%5D/route.ts).
- Set `STRIDEGUARD_ENV=production`, both demo flags `false`, empty `NEXT_PUBLIC_API`, and `https://strideguard-gewx.vercel.app` for `WEB_ORIGIN`, `NEXT_PUBLIC_SITE_URL`, and Supabase Auth Site URL + `/login`, `/workspace`, `/reset` redirect URLs.
- Apply migrations `001` through `005` sequentially in Supabase before publishing multi-role guided features (`docs/RELEASE.md`).

## Container Topology (`compose.yaml`)

See [Diagram 12 — Deployment Architecture](architecture/deployment.md).

- Both `web` (`node:24-slim`) and `api` (`python:3.11-slim`) containers drop root privileges (`USER node` / `USER stride`), define `HEALTHCHECK` commands, and bind exclusively to `127.0.0.1` (`127.0.0.1:3000` and `127.0.0.1:8000`).
- `api` sets `mem_limit: 2g`, `STRIDEGUARD_ENV=production`, and `STRIDEGUARD_DEMO_MODE=false`.
- Terminate external HTTPS (`443`) at a reverse proxy (Caddy/Nginx/ALB) enforcing:
  - Maximum client request body `>= 105M` / strictly bounded at `100 MiB` upload cap.
  - TLS + HSTS (`Strict-Transport-Security`).
  - Proxy request timeouts accommodating streaming range video and slow uploads.

## Health, Graceful Shutdown & Rollback

1. **Startup & lease recovery:** On FastAPI lifespan startup, `JobManager.start()` invokes `reclaim_stale_jobs()` to recover jobs left orphaned by unexpected restarts up to `max_attempts`, then begins worker heartbeats (15s interval).
2. **Readiness:** Point orchestrator readiness probes at `GET /ready` (verifies database/store and pinned MediaPipe `.task` asset).
3. **Graceful shutdown:** FastAPI lifespan cleanly signals `JobManager.stop()` to finish in-flight work or release worker threads on `SIGTERM`.
4. **Rollback:** Never run destructive `DROP TABLE` migrations on production data without prior database snapshots. Application rollbacks re-pin the prior immutable container digest while maintaining additive column compatibility (`001`–`003`).

## Known Limitations

- `docker` was not available in the local verification environment; Compose syntax, non-root `Dockerfile` builds, and security configurations were inspected statically and must be executed cleanly in your target container CI/host prior to rollout.

## Related Documentation

- [Deployment Architecture Diagram](architecture/deployment.md)
- [Service Boundaries & Operations](operations.md)
- [Database Schema](DATABASE.md)

### Onboarding clinicians

Each clinician should use /signup with their work email and return through /login. Allow the deployed /login URL in Supabase Auth redirect settings. Review professional details in Supabase Authentication user metadata. These fields are self-reported and editable by the user, so verify registration independently before approval. Keep email confirmation and clinician verification enabled. To disable the request button, set NEXT_PUBLIC_ALLOW_SIGNUP=false and disable public signups in Supabase.

After verifying the clinician's identity and confirmed email, copy their user UUID from Supabase Authentication. In Table Editor, insert a row into public.clinicians with that user_id and role clinician. Leave timestamps at their defaults. The user can select Check again to load their own records. Never grant users permission to insert their own roles.

Run `node web/tests/clinician-access.cjs` with the configured frontend running locally. It simulates two accounts and checks approval, sign-out and record separation without writing to Supabase.
