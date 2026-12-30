# Security Architecture & Threat Controls

## Purpose and Scope

Documents authentication, authorization, upload validation, streaming token design, CSP/HTTP headers, AI prompt-injection hardening, and verified test coverage across StrideGuard.

## Relevant Implementation Files

- [backend/main.py](../backend/main.py), [backend/store.py](../backend/store.py), [backend/jobs.py](../backend/jobs.py), [backend/coach.py](../backend/coach.py)
- [supabase/migrations/003_security_jobs_audit.sql](../supabase/migrations/003_security_jobs_audit.sql)
- [web/next.config.mjs](../web/next.config.mjs)
- [web/src/app/workspace/api.ts](../web/src/app/workspace/api.ts)
- [backend/tests/test_security_and_jobs.py](../backend/tests/test_security_and_jobs.py)

## Key Controls

### 1. Fail-Closed Authentication & Explicit Demo Isolation
- Unauthenticated demo mode is rejected unless **both** `STRIDEGUARD_ENV=development` and `STRIDEGUARD_DEMO_MODE=true` are set cleanly (`backend/store.py`). Partial or conflicting config raises runtime startup/configuration refusal.
- `_check_local_boundary` (`backend/main.py`) rejects demo requests unless peer client host is loopback (`127.0.0.1`, `::1`, `localhost`, or FastAPI `testclient`), `request.url.hostname` is loopback, and any `Origin` header matches allowed origins (`WEB_ORIGIN` + loopback ports). Do **not** rely solely on spoofeable HTTP `Host` headers.
- Frontend demo mode requires build-time `NEXT_PUBLIC_DEMO_MODE=true` and loopback host checks in `web/src/app/workspace/api.ts`; production builds leave it unset so `/workspace` fails closed at the Supabase sign-in wall.

### 2. Authorization & BOLA Prevention
- FastAPI extracts JWT bearer tokens via `Authorization: Bearer ...`, validates the session with Supabase Auth (`auth()`), enforces verified clinician membership when enabled (`is_verified_clinician`), and filters every query explicitly by `owner_id`.
- Service-role credentials stay strictly server-side (`SUPABASE_SERVICE_ROLE_KEY`), never exposed via `NEXT_PUBLIC_*` environment variables.
- Composite foreign keys `(owner, patient)` in Postgres add defense-in-depth against accidental cross-owner record creation.

### 3. Upload & Media Processing Safety
- Multipart uploads stream in `256 KiB` chunks with hard cap `100 MiB` (`104,857,600` bytes), refusing oversized streams before loading into memory.
- `_probe_upload` inspects file signatures/FTYP brands (`MP4`, `MOV`, `WebM`) and decodes initial headers with PyAV to confirm valid video streams, maximum frame area (`9 MP`), and maximum duration (`90 s`) before accepting jobs (`202 Accepted`).
- Non-root Docker container execution (`stride` user in `backend/Dockerfile` and `web/Dockerfile`).

### 4. Private Playback Tokens
- Video streaming (`GET /visits/{id}/video`) never exposes public storage URLs. Callers authenticate either via Supabase bearer token + ownership check or an HMAC-SHA256 `playback_token` scoped cleanly to `(owner_id, assessment_id)` with expiration and constant-time digest comparison (`hmac.compare_digest`), enabling secure HTTP `206 Partial Content` `<video>` range playback.

### 5. HTTP Security Headers & OpenAPI Boundaries
- Hosted FastAPI disables `/docs`, `/redoc`, and `/openapi.json` unless `ENABLE_OPENAPI=true`.
- FastAPI responses add `Cache-Control: no-store` on patient/visit APIs, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and request correlation headers (`X-Request-Id`).
- Next.js (`web/next.config.mjs`) serves restrictive `Content-Security-Policy` (allowing `wasm-unsafe-eval` + `blob:`/`mediastream:`/`data:` needed exclusively for on-device MediaPipe/camera previews), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, and `X-Robots-Tag: noindex, nofollow` on `/workspace` and `/live`.

### 6. Local Assistant Boundary (`backend/coach.py`)
- Rejects prompt-injection attempts and invalid tool labels outside the fixed allowlist (`summary`, `angles`, `tracking`, `safety`).
- Refuses diagnostic questions deterministically (`source: "deterministic"`) and falls back gracefully within bounded timeouts when Ollama is unreachable.

## Known Limitations

- Video transcoding/decoding still runs inside worker subprocesses/threads of the backend container rather than separate hardened sandboxed microVMs; add OS/container memory & CPU quotas in multi-tenant production.
- Audit/compliance certifications (HIPAA, GDPR, DPDP Act) require formal organizational controls, BAA/DPA agreements, encryption-at-rest key rotation, and third-party penetration testing outside software code alone.

## Verification Instructions

- Backend security & authorization tests: `.venv/bin/pytest -v backend/tests/test_security_and_jobs.py backend/tests/test_api.py`
- Database RLS & cross-owner SQL tests: `node supabase/tests/check.mjs`

## Related Documentation

- [Authentication Sequence](architecture/authentication.md)
- [Privacy & Trust Boundaries](architecture/privacy-boundaries.md)
- [Privacy & Retention Policy](PRIVACY.md)
- [Database Schema](DATABASE.md)
