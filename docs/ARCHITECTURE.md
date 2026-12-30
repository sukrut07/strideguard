# System Architecture

## Purpose and Scope

Documents the end-to-end technical architecture of StrideGuard across the Next.js frontend, MediaPipe browser vision module, FastAPI backend, durable background job processor, Supabase persistence layer, local Ollama assistant, and offline experimental ML pipelines.

## High-Level Boundary Summary

1. **Public Web Application (`web/src/app/`):** Statically generated public educational pages (`/`, `/testing`, and 11 `/[topic]` guides) load zero heavy computer-vision or workspace charting dependencies.
2. **Clinician Workspace & Live Detection (`web/src/app/workspace/`, `web/src/app/live/`):** Dynamic client application protected by Supabase Auth + verified clinician checks in hosted mode, or explicit opt-in loopback demo mode (`STRIDEGUARD_DEMO_MODE=true` + `NEXT_PUBLIC_DEMO_MODE=true`). Live camera frames never leave the browser.
3. **Backend API & Durable Job Manager (`backend/main.py`, `backend/store.py`, `backend/jobs.py`):** Streams video uploads (`256 KiB` chunks up to `100 MiB`), probes media containers via PyAV (`_probe_upload`), persists durable `assessment_jobs` records with worker leases and retries, runs pose/TUG analysis (`backend/vision/pose.py`, `backend/biomechanics/tug.py`), and streams private playback via HMAC `playback_token` + HTTP `206 Partial Content`.
4. **PostgreSQL & Private Storage (`supabase/migrations/`):** Enforces owner isolation via composite FKs (`(owner, patient)`), `SELECT`-only owner RLS for browser JWTs, and private `recordings` storage.
5. **Isolated ML Research (`backend/ml/`, `docs/mocap/`):** Strictly offline experimental model training, optical motion capture evaluation, and ONNX parity testing. No experimental model output writes to clinical reports.

## Architecture Diagrams Inventory

All 15 architecture diagrams live in [docs/architecture/](architecture/) and are validated in CI (`scripts/validate-docs.mjs`):

| # | Diagram | Document |
|---|---|---|
| 1 | System Context | [system-context.md](architecture/system-context.md) |
| 2 | Container Architecture | [container-architecture.md](architecture/container-architecture.md) |
| 3 | Live Camera Pipeline | [camera-pipeline.md](architecture/camera-pipeline.md) |
| 4 | TUG Assessment Workflow | [assessment-workflow.md](architecture/assessment-workflow.md) |
| 5 | Authentication Sequence | [authentication.md](architecture/authentication.md) |
| 6 | Video Processing Sequence | [video-processing.md](architecture/video-processing.md) |
| 7 | Database ER Diagram | [database-erd.md](architecture/database-erd.md) |
| 8 | Assessment State Machine | [assessment-lifecycle.md](architecture/assessment-lifecycle.md) |
| 9 | Privacy & Trust Boundaries | [privacy-boundaries.md](architecture/privacy-boundaries.md) |
| 10 | AI Assistant Architecture | [ai-assistant.md](architecture/ai-assistant.md) |
| 11 | Machine Learning Research Pipeline | [ml-pipeline.md](architecture/ml-pipeline.md) |
| 12 | Deployment Architecture | [deployment.md](architecture/deployment.md) |
| 13 | CI/CD Workflow | [ci-cd-workflow.md](architecture/ci-cd-workflow.md) |
| 14 | SEO Route Architecture | [seo-architecture.md](architecture/seo-architecture.md) |
| 15 | Error Handling & Recovery | [error-recovery.md](architecture/error-recovery.md) |

## Known Architectural Trade-Offs

- **Postgres-backed job queue (`assessment_jobs` + `ThreadPoolExecutor`) vs Redis/Celery:** Chosen to avoid introducing separate broker infrastructure while still providing durable job states, stale-lease recovery on worker restart, retry backoff, and cancellation. Horizontal scaling across many containers requires matching shared media storage (Supabase Storage or shared volume) and careful tuning of `MAX_CONCURRENT_JOBS`.
- **Single-process video decoding:** PyAV + MediaPipe run inside worker threads of the API container rather than isolated sandbox VMs; reverse-proxy body caps (`100 MiB`), PyAV probe validation (`9 MP`, `90 s`), and container memory caps (`mem_limit: 2g`) mitigate resource exhaustion today, with out-of-process worker sandboxing planned for multi-tenant hardening.

## Related Documentation

- [API Reference](API.md)
- [Database Schema](DATABASE.md)
- [Security Architecture](SECURITY.md)
- [Deployment Guide](DEPLOYMENT.md)
