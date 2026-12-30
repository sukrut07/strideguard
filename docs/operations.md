# Service boundaries and operations

## Purpose and scope

This document defines operational responsibilities, authentication modes, durable upload/job processing, storage streaming, and release requirements for running StrideGuard locally and in hosted deployments.

## Identity, clinician access, and consent

Local demo mode is opt-in and fails closed: `STRIDEGUARD_ENV=development` **and** `STRIDEGUARD_DEMO_MODE=true` must both be set on the backend (`backend/store.py`) while the request boundary (`_check_local_boundary` in `backend/main.py`) validates loopback peer IPs alongside host/origin allowlists. Production/hosted environments (`STRIDEGUARD_ENV=production` or partial/missing Supabase configuration) refuse unauthenticated access.

In hosted mode, the browser obtains a Supabase Auth JWT bearer token and passes it to FastAPI. FastAPI verifies the token against Supabase Auth, confirms active verified status in the `clinicians` table (`is_verified_clinician`), and applies explicit `owner_id` filtering on every service-role query (`supabase/migrations/003_security_jobs_audit.sql`). Account self-registration does not grant clinician privileges automatically; operators provision verified rows in `clinicians`.

Each assessment captures an immutable `consent_records` entry alongside `retention_until`, and `audit_logs` stores PHI-scrubbed request and action events (`GET /audit`). Withdrawing consent (`POST /visits/{id}/withdraw-consent`) or deleting a visit/patient (`DELETE /visits/{id}`, `DELETE /patients/{id}`) removes derived records and storage media cleanly. Note that exported PDFs, backups created outside PostgreSQL/Storage, and downstream copies remain under organizational retention controls.

## API, uploads, durable jobs, and streaming

| Endpoint | Behavior |
|---|---|
| `GET /health`, `GET /ready` | Process liveness and storage/worker readiness |
| `GET`, `POST /patients`, `DELETE /patients/{id}` | Paginated owner-scoped directory (`X-Total-Count`), creation, cascade deletion |
| `POST /patients/{id}/visits` | Streaming chunked (`256 KiB`) upload up to `100 MiB`, media container + PyAV probe (`9 MP` max frame, `90 s` max duration), `Idempotency-Key`, returns `202` |
| `GET /visits`, `GET /visits/{id}` | Owner-scoped summaries, full evidence, signed short-lived `playback_token` |
| `POST /visits/{id}/cancel` | Cancels queued/active processing job cleanly |
| `GET /visits/{id}/video` | Authenticated streaming with HTTP `206 Partial Content` range requests via bearer header or signed HMAC `playback_token` |
| `PATCH /visits/{id}` | Updates notes and review confirmation (`reviewed` disallowed on `failed` / `cancelled`) |
| `POST /visits/{id}/withdraw-consent`, `DELETE /visits/{id}` | Consent withdrawal / permanent assessment deletion |
| `GET /audit` | Owner-scoped audit log retrieval |
| `POST /coach` | Bounded loopback Ollama/Qwen routing (`<= 2500 ms` fallback) with deterministic prompt-injection-resistant responses |

Video uploads stream to temporary storage with media container inspection (`_probe_upload`) before creating a persistent `assessment_jobs` record. `backend/jobs.py` (`JobManager`) runs a bounded `ThreadPoolExecutor`, emits 15-second worker heartbeats, reclaims stale leases on startup, enforces configurable processing timeouts (`JOB_TIMEOUT_SECONDS`), retries transient errors up to configurable limits with backoff, and transitions corrupt media or timed-out jobs directly to `failed` with temporary-file cleanup.

## Hosted release prerequisites

- Terminate TLS at a reverse proxy with matching upload size ceilings (`100 MiB`) and security headers (`CSP`, `Permissions-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`). Keep OpenAPI disabled in production (`ENABLE_OPENAPI=false`, default).
- Provision verified clinician credentials intentionally (`clinicians`), configure database/storage backup schedules and retention purge jobs, and run isolation checks against a staging Supabase project before pilot evaluation.
- Isolate untrusted video decoding in dedicated worker containers/cgroups and capture external clinical validation metrics before making any clinical performance claims.

## Related documentation

- [Architecture overview](ARCHITECTURE.md)
- [API reference](API.md)
- [Security model](SECURITY.md)
- [Privacy & retention](PRIVACY.md)
- [Deployment guide](DEPLOYMENT.md)
