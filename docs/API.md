# Backend API Reference

## Purpose and Scope

Documents the FastAPI REST endpoints, authentication boundaries, streaming media upload constraints, HTTP Range playback tokens, pagination headers, and structured error envelopes implemented in `backend/main.py`.

## Relevant Implementation Files

- [backend/main.py](../backend/main.py)
- [backend/store.py](../backend/store.py)
- [backend/jobs.py](../backend/jobs.py)
- [backend/coach.py](../backend/coach.py)
- [web/src/app/workspace/api.ts](../web/src/app/workspace/api.ts)

## Authentication & OpenAPI Policy

- **Hosted mode:** Every clinical route requires `Authorization: Bearer <supabase_jwt>` validated against Supabase Auth, plus active membership in `public.clinicians` when `REQUIRE_CLINICIAN_ROLE` applies. Requests are scoped strictly to the resolved `owner` UUID.
- **Explicit loopback demo mode:** Active only when both `STRIDEGUARD_ENV=development` and `STRIDEGUARD_DEMO_MODE=true`. `_check_local_boundary` restricts requests to loopback client IPs, loopback hostnames, and allowed loopback origins (`WEB_ORIGIN` + `localhost:3000`).
- **Interactive OpenAPI docs:** Disabled in hosted production unless `ENABLE_OPENAPI=true` (`/openapi.json`, `/docs`, `/redoc`).
- **Headers:** All responses emit `X-Request-Id`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and `Cache-Control: no-store` on API routes.

## Endpoints Summary

| Method & Path | Auth | Behavior & Status Codes |
|---|---|---|
| `GET /health` | Public | Liveness probe returning `{"status": "ok"}` (`200`). |
| `GET /ready` | Public | Checks backing store connectivity and required MediaPipe asset presence (`200` or `503`). |
| `GET /patients` | `auth` | Paginated list of owned patients (`limit` `1–500`, `offset >= 0`); emits `X-Total-Count`. |
| `POST /patients` | `auth` | Creates a patient record (`label`, optional `history`), logs `patient.create` (`200`). |
| `DELETE /patients/{patient}` | `auth` | Deletes patient, visits, and stored video clips if no job is actively queued/processing (`200` / `409`). |
| `GET /visits` | `auth` | Paginated owned assessment summaries (`status`, `patient`, `limit`, `offset`), omitting dense frame arrays; emits `X-Total-Count`. |
| `POST /patients/{patient}/upload-url` | `auth` | Returns `{mode, upload_id, signed_url?, max_bytes}` for direct-to-Supabase Storage uploads bypassing serverless proxy body caps (`200`). |
| `POST /patients/{patient}/visits/from-storage` | `auth` | Finalizes a signed direct upload (`upload_id`, `mime`, `setup`), verifies `<= 100 MiB` + PyAV probe, moves pending object into private storage, and queues job (`202` / `413` / `415`). |
| `POST /patients/{patient}/visits` | `auth` | Streams multipart video upload in `256 KiB` chunks (`<= 100 MiB`), validates container + PyAV probe (`<= 9 MP`, `<= 90 s`), honors optional `Idempotency-Key`, creates consent record, enqueues durable job (`202 Accepted`). |
| `POST /visits/{id}/process` | `auth` | Idempotently claims and runs a queued assessment under DB lease lock (`200`), supporting serverless environments without persistent worker threads. |
| `GET /visits/{id}` | `auth` | Returns full owned assessment evidence, computed eligibility flag for STEADI screening notice, and a short-lived signed `playback_token`. |
| `GET /visits/{id}/video` | `auth` or `playback_token` | Streams private clip with `Accept-Ranges: bytes` and HTTP `206 Partial Content` byte-range support (`200` / `206` / `416`; caps Vercel serverless `206` chunks at `2 MiB`). |
| `PATCH /visits/{id}` | `auth` | Updates `notes` and `reviewed` flag; refuses `reviewed = true` on `failed`, `cancelled`, `rejected`, or non-complete assessments. |
| `POST /visits/{id}/cancel` | `auth` | Cancels queued/processing job and transitions assessment status to `cancelled`. |
| `POST /visits/{id}/withdraw-consent` | `auth` | Marks consent withdrawn, cancels queued jobs if stopped safely, deletes assessment & media, audits withdrawal. |
| `DELETE /visits/{id}` | `auth` | Permanently removes assessment and stored media (`409` while `queued` or `processing`). |
| `GET /audit` | `auth` | Returns PHI-scrubbed owner audit trail (`limit` `1–200`). |
| `POST /coach` | `auth` (local only) | Loopback AI assistant tool selector; returns `404` in hosted deployments. |

## Standard Error Format

Handled errors emit JSON with correlation metadata (`X-Request-Id`), HTTP status code (`400`, `401`, `403`, `404`, `409`, `413`, `416`, `422`, `500`), and concise message (`detail`) without leaking database internals or patient identifiers.

## Related Documentation

- [Video Processing Sequence](architecture/video-processing.md)
- [Service Boundaries & Operations](operations.md)
- [Security Architecture](SECURITY.md)
