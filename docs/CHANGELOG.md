# Changelog

## Audit & Production-Readiness Upgrade (`upgrade/strideguard-comprehensive-audit`)

### Security, Privacy & Database (`supabase/`, `backend/`)
- Replaced implicit demo fallback with opt-in `STRIDEGUARD_ENV=development` + `STRIDEGUARD_DEMO_MODE=true` gating and strict loopback peer-IP + host + origin verification (`backend/store.py`, `backend/main.py`).
- Added Supabase migration `003_security_jobs_audit.sql` introducing `clinicians`, `consent_records`, `audit_logs`, `assessment_jobs`, review/cancellation columns, and `'cancelled'` status constraint.
- Enforced verified clinician check (`is_verified_clinician`) and expanded PGlite RLS + isolation checks in `supabase/tests/verify.sql`.
- Added PHI-scrubbed `audit_logs`, `POST /visits/{id}/withdraw-consent`, and `DELETE /visits/{id}` / `GET /audit`.
- Replaced full-video memory buffering with `256 KiB` streaming uploads, PyAV media container/stream/resolution/duration probing (`_probe_upload`), `Idempotency-Key` support, and signed HMAC `playback_token` HTTP `206 Partial Content` streaming.
- Replaced in-process `BackgroundTasks` inference lock with Postgres-backed `JobManager` (`backend/jobs.py`) featuring startup stale-lease recovery, 15s heartbeats, configurable timeouts, retries, and `POST /visits/{id}/cancel`.

### Computer Vision, Biomechanics & AI Assistant
- Fixed empty-stream crash, added container rotation handling (`_stream_rotation`), skipped MediaPipe on dark frames, and preserved frame metadata on rejections (`backend/vision/pose.py`).
- Added monotonic timestamp, non-zero path span, pre-cue filtering, and sustained >=2-frame phase transition checks (`backend/biomechanics/tug.py`).
- Hardened `backend/coach.py` against prompt injection and invalid tools; added `"angles"` / `"tracking"` deterministic fallback and response `"source"` tagging.
- Fixed marker flip lateral channel negation (`flipped[:, 0] = -flipped[:, 0]`) in `backend/ml/retune.py` while keeping all experimental ML models isolated from clinical reporting.

### Frontend, Live Camera, Accessibility & SEO (`web/`)
- Fixed Live Detection `Session report` button so in-page scroll does not mutate `location.hash` or unmount active camera streams; removed per-second live-region timer chatter and surfaced clear retry controls after startup timeouts.
- Suppressed clinician review confirmation UI on `failed`/`cancelled` assessments, added client pre-validation (`>= 30%` path, `0.4–90 s` cue, `<= 100 MiB` file), cancellation/withdrawal actions, and duplicate-submit guards.
- Fixed all measured `axe-core` contrast/ARIA issues across `light`, `dark`, `light-contrast`, and `375px` mobile views; resolved `1024px` horizontal overflow; restored print CSS visibility for visit rows; eliminated hydration mismatches via pre-paint inline theme script and `useSyncExternalStore`.
- Dynamically split `MetricsChart`, simplified `MovementPreview`/`CoverageRing` to inline SVGs (`-33.5%` JS on docs/testing/workspace routes), added `not-found.tsx`/`error.tsx`/`next.config.mjs` CSP/headers, added `/testing` to sitemap with JSON-LD, removed `/robot.txt` redirect, and fixed duplicate React keys in handbook references.

### Documentation, Diagrams & CI
- Created `docs/AUDIT.md`, 15 Mermaid diagrams in `docs/architecture/`, synchronized existing research/operations docs, added `CONTRIBUTING.md`, `SECURITY.md`, comprehensive architecture/security/privacy/SEO/testing docs, doc/Mermaid validator `scripts/validate-docs.mjs`, and `.github/workflows/ci.yml`.

## Guided workspaces · unreleased

Added role-specific access, restricted plans, camera pairing, session summaries, shared reports, signed review history, local guardian observations and subgroup file checks. See [migration and deployment notes](guided/README.md).
