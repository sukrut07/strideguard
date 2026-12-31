# Production readiness review · 31 December 2026

Baseline `37c414f` includes preview fix `8bc5214` and live reports `ea28a92`. Release remains on hold pending representative camera tests, hosted identity and retention checks, and clinical review. The older audit below is historical.

## Issue register

|Priority and state|Location|Reproduction and impact|Change or next check|
|---|---|---|---|
|High · research only|backend/ml/temporal.py, docs/model-card.md|Replay held-out chair windows. Each model calls over half squats.|Keep all three offline. Obtain repetition boundaries, bilateral webcam coverage and separate site validation.|
|High · mitigated|web/src/app/workspace/detector.ts, capture.tsx|Hide the recording tab long enough for browser frame callbacks to stop. The old 6.5 s frame timer could stop the recording.|Disarm frame starvation timeout while hidden and rearm on return. Preserve explicit stop, disconnect and clinical supervision gates. Test real browser background suspension before release.|
|High · fixed in testing|web/src/app/live/live.tsx|With the worker and lab enabled, switch to Quality during inference. Drawing through a detached canvas ref ended capture.|Skip drawing until the ref returns. Exercise option changes, annotation and shutdown in camera-performance.mjs.|
|High · mitigated|backend/main.py, web/src/app/error.tsx|Trigger an API error on a record path or throw a route error with sensitive text. Old logs used literal paths, caller request IDs and exception messages.|Generate correlation IDs server-side, log route templates and omit client error messages. Review hosting and proxy access logs separately.|
|Medium · fixed|web/src/app/workspace/detector.ts|Leave permission prompt unanswered, then approve after cancellation.|Bound permission wait to 45 seconds and stop late local tracks. Provide retry and preserve ownership of supplied streams.|
|Medium · fixed|web/src/app/workspace/pair.tsx|Disconnect or close during lens replacement. Pending timers retained the peer and late completion could reattach a stopped stream.|Clear timers, handlers and video source on close. Check peer identity after replacement.|
|Medium · fixed|web/src/app/live/live.tsx, window.ts|Enable preview and inspect the history path on each frame. Shifting and building unused trails caused avoidable allocation.|Use a 120-entry circular history and build a short trail only in Trails mode. Timestamp readings before worker dispatch.|
|Medium · fixed|web/next.config.mjs, web/src/components/AccordionGallery.tsx, web/src/app/workflow.tsx|Open FAQ and inspect image responses with hosted image optimization disabled. Original panels each exceed 1 MB.|Serve precomputed WebP variants and preload the hero linework. Verify dimensions and both themes.|
|Medium · open|backend/requirements.txt, local Python environment|Import backend.main on this Mac. PyAV and OpenCV both register AVFoundation receiver classes.|Verify compatible binary builds or isolate video imports in a clean release environment. Avoid replacing native libraries in place.|
|Low · fixed|web/tests/landing-review.mjs|At 390 px, play the video before its intersection observer assigns a source. The play promise can remain pending.|Scroll it into view and verify real playback. Dedicated tests cover offscreen pause and motion settings.|

## Scope and evidence

- Browser sweep of the root, login, signup, reset, profile, workspace, companion, live redirect, testing and all 17 topics. The sweep checks local link targets and horizontal overflow. Workflow tests cover sign-in, dashboard, assessment navigation, patient directories, review, role switching, sharing UI and WebRTC. It does not exhaust every possible interaction.
- FastAPI inventory after changes includes 22 clinician dependencies, 12 identity dependencies, one playback dependency and three explicit exceptions for health, readiness and guest signaling. The guest path relies on pairing credentials. See backend/tests/test_security_and_jobs.py for the policy check. Review also covered the Next API proxy, local demo restrictions and PGlite ownership tests. No production schema access.
- Preserve the reviewed protocol, independent stopwatch, signed snapshots and manual paths. Experimental observations never authorize a clinical action. See [test scope](TEST-RESULTS.md), [benchmarks](PERFORMANCE-BENCHMARKS.md), [ML results](ML-EVALUATION.md), [feature flags](FEATURE-IMPLEMENTATION.md) and [optimization notes](OPTIMIZATION-REPORT.md).

---

# StrideGuard Comprehensive Technical & Clinical Safety Audit

- **Audit Date:** 2026-12-30
- **Baseline Commit:** `49b9011` (`main`)
- **Working Branch:** `upgrade/strideguard-comprehensive-audit`
- **Scope:** Full-stack repository inspection across `web/`, `backend/`, `supabase/`, `docs/`, `scripts/`, and `.github/workflows/`, paired with local execution, Playwright visual/DOM/overflow checks, `axe-core` WCAG 2.2 AA scans, `pytest`, `ruff`, PGlite SQL isolation checks, and production `next start` baseline measurements.

---

## Executive Baseline Summary

| Check | Baseline Result | Notes |
|---|---|---|
| Backend tests (`.venv/bin/pytest`) | **Failed collection (7 errors)** | Missing `pythonpath = ["."]` in `pyproject.toml`; `.venv/bin/python -m pytest` passed **26/26** |
| Backend linter (`.venv/bin/ruff check backend`) | **Passed** | 0 errors |
| Supabase PGlite (`node supabase/tests/check.mjs`) | **Passed** | Only covers 2 basic assertions; misses `anon`, write denial, FKs, storage bucket |
| Offline ML parity (`network.mjs`, `optical.mjs`) | **Passed** | Emits Node `MODULE_TYPELESS_PACKAGE_JSON` warning (`"type": "module"` absent) |
| Release gate (`node web/tests/benchmark.mjs --gate`) | **Failed (exit 1)** | 6/8 ML release gates unmet (`docs/benchmark.json`); intentionally isolated from clinical path |
| Frontend lint & typecheck (`eslint`, `tsc --noEmit`) | **Passed** | 0 errors |
| Production build (`next build --webpack`) | **Passed** | Warns on parent lockfile (`outputFileTracingRoot` unset in missing `next.config.*`) |
| Console / runtime errors (Playwright) | **1 error on `/documentation`** | Duplicate React key `"CDC chair stand"` in `handbook.tsx` |
| Responsive overflow (`320`–`1920px`, `next start`) | **1 failure on `/` at `1024px`** | `351px` overflow caused by `.movement-preview` `Recharts` container (`DIV.recharts-wrapper`) |
| `axe-core` WCAG (`light`, `dark`, `light-contrast`, `375px`) | **Multiple serious violations** | `/`: `aria-hidden-focus` + `color-contrast` (scroll-reveal opacity & button styles); `/workspace#Live-Detection`: invisible white-on-white tabs & plan items (`1.26:1`), dark rail text in `.light.contrast` (`1.88–4.02:1`) |

---

## Severity & Classification Legend

- **P0 (Critical):** Security boundary failure, data loss / corruption, unauthenticated access in hosted mode, or broken core clinician/live workflow.
- **P1 (High):** Major reliability, memory exhaustion, privilege/audit/retention gap, clinical safety UI defect, or severe WCAG contrast/accessibility failure.
- **P2 (Medium):** Functional edge case, SEO/canonical/crawler defect, CSS cascade/print bug, performance drag, or stale documentation.
- **P3 (Low):** Cleanup, dead code, missing package metadata, or non-critical DX polish.
- **Classification:**
  - **Confirmed Defect:** Directly observed in source code and/or reproduced via tests, browser rendering, or `axe-core`.
  - **Suspected Risk:** Architectural vulnerability or race condition inferred from code paths under load/concurrency/failure.
  - **Proposed Enhancement:** Production-readiness hardening, observability, CI, or documentation capability gap.

---

## Detailed Findings Register

### SG-001 — Silent unauthenticated local demo fallback & partial-env `KeyError`
- **Severity:** P0 · **Classification:** Confirmed Defect
- **Affected Files:** `backend/store.py:13-24`, `backend/main.py:46-59`, `web/src/app/workspace/api.ts:2-7`
- **Evidence:** `Store.__init__` sets `self.local = not (os.getenv("SUPABASE_URL") or os.getenv("SUPABASE_SERVICE_ROLE_KEY"))`. If both are absent, the API silently boots into unauthenticated local demo mode (`owner = "demo"`). If only one variable is set, `os.environ[...]` raises an unhandled `KeyError`. Frontend `api.ts:7` uses `demo = !url && !cloud`, silently entering demo mode when public env vars are missing.
- **Reproduction:** Start `uvicorn backend.main:app` with empty env and call `GET http://localhost:8000/patients`; or set only `SUPABASE_URL` and request `/patients`.
- **Root Cause:** Environment absence is overloaded as an implicit demo flag rather than requiring explicit opt-in and fail-closed validation.
- **User Impact:** Misconfigured hosted deployments risk silently serving unauthenticated demo endpoints or crashing on first request.
- **Proposed Correction:** Require explicit opt-in (`STRIDEGUARD_DEMO_MODE=true` and `NEXT_PUBLIC_DEMO_MODE=true`) restricted to non-production local environments; fail closed (`RuntimeError` / `HTTP 503`) whenever configuration is missing or partial in hosted mode.
- **Test Requirements:** Backend unit tests covering unset env (fails closed), partial env (fails closed), production env + demo flag (fails closed), and explicit local demo opt-in (succeeds on loopback).
- **Resolution Status:** Resolved (`backend/store.py`, `backend/main.py`, `backend/demo.py`, `web/src/app/workspace/api.ts`; verified in `test_security_and_jobs.py` & `test_api.py`).

### SG-002 — Host/Origin header spoofing bypasses local demo boundary; CORS mismatch
- **Severity:** P0 · **Classification:** Confirmed Defect
- **Affected Files:** `backend/main.py:27-32, 46-59`, `backend/Dockerfile:10`
- **Evidence:** `auth()` checks `request.url.hostname` (derived from spoofable `Host` header) and permits `origin is None` while `backend/Dockerfile:10` binds `0.0.0.0:8000`. Additionally, `auth()` permits `http://127.0.0.1:3000` and `::1`, whereas `CORSMiddleware` only allows `WEB_ORIGIN` (`http://localhost:3000`), blocking `127.0.0.1:3000` preflights.
- **Reproduction:** Send `curl -H "Host: localhost" http://<lan-ip>:8000/patients` without `Origin`; or load workspace on `http://127.0.0.1:3000` and observe CORS failure.
- **Root Cause:** Trusting HTTP `Host` instead of actual client socket IP (`request.client.host`), omitting `http://127.0.0.1:3000` / `http://[::1]:3000` in CORS, and allowing arbitrary `Origin: None` in browser-facing routes.
- **User Impact:** Exposed local containers can be accessed remotely via `Host: localhost`; local developers using `127.0.0.1:3000` hit CORS errors.
- **Proposed Correction:** Verify actual socket peer IP (`127.0.0.1`, `::1`, `testclient`), validate `Host` via explicit allowlist, align local CORS origins (`localhost`, `127.0.0.1`, `[::1]`), and document loopback-only proxy assumptions.
- **Test Requirements:** API tests verifying spoofed `Host` from non-loopback peer IP returns `403`, valid loopback succeeds, and `127.0.0.1:3000` CORS headers pass.
- **Resolution Status:** Resolved (`backend/main.py` `_check_local_boundary` & `_allowed_cors_origins`; verified in `test_security_and_jobs.py` & Chromium Playwright audit).

### SG-003 — Clicking "Session report" in Live Detection unmounts `<Live />` and wipes active trials
- **Severity:** P0 · **Classification:** Confirmed Defect
- **Affected Files:** `web/src/app/live/live.tsx:479-483, 515-524`, `web/src/app/workspace/clinic.tsx:213-223`
- **Evidence:** Inside `Workspace`, `Live` renders `<a href="#results">Session report ({rows.length})</a>` and `<a href="#results">Report ({rows.length}) ↓</a>`. Clicking either link mutates `location.hash` to `#results`, triggering `clinic.tsx`'s `hashchange` listener, which maps unknown hash `"results"` to `"Overview"`, unmounting `<Live />`, stopping the camera, and discarding all in-memory `rows`.
- **Reproduction:** Start a trial in `/workspace#Live-Detection` until `rows.length > 0`, click `Session report (1)` or `Report (1) ↓`, and observe immediate redirect to Overview with lost session state.
- **Root Cause:** Hash-based workspace routing conflicts with intra-page `<a href="#results">` anchor links.
- **User Impact:** Clinician or operator loses live camera stream and unsaved trial session report upon clicking the report shortcut link.
- **Proposed Correction:** Replace `<a href="#results">` in `live.tsx` with a `<button type="button" className="ghost ...">` that calls `document.getElementById("results")?.scrollIntoView({ behavior: "smooth" })` (respecting reduced motion) without changing `location.hash`.
- **Test Requirements:** Playwright test starting a timed trial, clicking `Session report`, asserting `Live Detection` remains mounted and `#results` scrolls into view with trials intact.
- **Resolution Status:** Resolved (`web/src/app/live/live.tsx` `<button>` `scrollToReport`; verified via `upgrade-regression.mjs` with active camera `srcObject`).

### SG-004 — Invisible white-on-white live tabs & session plan labels in Light mode
- **Severity:** P0 · **Classification:** Confirmed Defect (observed visually & via `axe-core`)
- **Affected Files:** `web/src/app/dashboard.css:77`, `web/src/app/live/studio.css:145, 163, 358, 566`
- **Evidence:** Baseline screenshot `_workspace__Live-Detection-desktop-1440.png` shows the 5 unselected right-panel tabs (`Overview`, `Joints`, `Movement`, `Quality`, `Assistant`) rendered as blank white boxes with invisible white text, and `axe-core` flagged `.plan-item:nth-child(5) > span` (`#ffffff` on `#dde5f2`, contrast `1.26:1`) and `.tabstrip > button` (`1.35:1` in light-contrast).
- **Root Cause:** `.light .spark .records button:not(.ghost)` (`dashboard.css:77`, specificity `(0,4,1)`) sets `color: white`, overriding `.desk .tabstrip button` (`studio.css:163`, `(0,2,1)`) and `.desk .plan-item` (`studio.css:358`, `(0,2,1)`).
- **User Impact:** Live Detection controls, tabs, and action plan steps are unreadable/unusable in default light mode.
- **Proposed Correction:** Scope `.light .spark .records button:not(.ghost)` via `:where(...)` or override with `.light .spark .desk .tabstrip button` and `.light .spark .desk .plan-item` with accessible light/dark foreground/background tokens (`>= 4.5:1`).
- **Test Requirements:** `axe-core` WCAG AA contrast check on `/workspace#Live-Detection` in `light`, `dark`, and `light-contrast` modes passing with 0 violations; visual verification via screenshot.
- **Resolution Status:** Resolved (`web/src/app/dashboard.css` `:where(.light...)` scoping & `web/src/app/live/studio.css` contrast tokens; `0` `axe-core` violations across `light`, `dark`, `light-contrast`, and `mobile375`).

### SG-005 — In-memory 100 MiB video buffering on upload, processing, and delivery
- **Severity:** P1 · **Classification:** Confirmed Defect
- **Affected Files:** `backend/main.py:112-115, 150-167, 184-187`, `backend/store.py:90-105`
- **Evidence:** `upload()` executes `data = file.file.read(104857601)` loading 100 MiB into Python RAM; `process()` downloads the entire video back into RAM via `db.video(owner, id)` before writing `NamedTemporaryFile`; `GET /visits/{id}/video` returns `Response(store().video(...))` holding another 100 MiB in RAM without streaming or HTTP `Range`.
- **Reproduction:** Inspect `backend/main.py:150, 113, 187` or upload/stream large clips concurrently.
- **Root Cause:** Synchronous `bytes` API across `Store.video` and `main.py` instead of streaming file paths and ranged responses.
- **User Impact:** High memory spikes/OOM under concurrent uploads or replays; broken Safari/progressive `<video>` seeking without `Accept-Ranges: bytes` / `206 Partial Content`.
- **Proposed Correction:** Stream `UploadFile` in 1 MiB chunks to a temp file enforcing size limit early; validate container header and PyAV video stream/dimensions/duration before persistence; support `StreamingResponse` + HTTP `Range` (`206 Partial Content`) and scoped short-lived playback tokens on `GET /visits/{id}/video`.
- **Test Requirements:** Backend tests for >100 MiB early rejection (`413`), container/MIME mismatch (`415`), `Range: bytes=0-1023` (`206`, `Content-Range`, `Accept-Ranges: bytes`), invalid range (`416`), and missing storage file (`404`).
- **Resolution Status:** Resolved (`256 KiB` chunk streaming, `_probe_upload`, HMAC `playback_token`, and HTTP `206` range delivery in `backend/main.py` & `backend/store.py`; verified in `test_security_and_jobs.py` & `upgrade-regression.mjs`).

### SG-006 — Non-durable in-process `BackgroundTasks` and global mutex bottleneck
- **Severity:** P1 · **Classification:** Confirmed Defect / Suspected Risk
- **Affected Files:** `backend/main.py:34, 107-129, 171`
- **Evidence:** `tasks.add_task(process, ...)` runs in-process without persistence, retries, timeouts, or startup recovery. A global `threading.Lock()` serializes all tenants, and `db.save(..., {"status": "processing"})` sits outside `try:`, while `except Exception:` calls `db.save(..., {"status": "failed"})` unguarded.
- **Reproduction:** Restart API while a visit is `"queued"` or `"processing"`: the visit remains permanently stuck in `"queued"`/`"processing"`, and `DELETE /patients/{patient}` permanently fails with `409 "Wait for processing"`.
- **Root Cause:** Lack of durable job table/queue, worker lease expiration, and exception isolation.
- **User Impact:** Dropped analyses on restarts, blocked patient deletions, and cross-tenant head-of-line stalling.
- **Proposed Correction:** Implement a PostgreSQL (`assessment_jobs` table) and local-JSON backed durable job queue with worker leases, heartbeat/stale-lease reclamation on startup, configurable retry limits with backoff, processing timeouts, bounded concurrency, and `POST /visits/{id}/cancel` + `DELETE /visits/{id}` endpoints.
- **Test Requirements:** Backend tests simulating crashed/stale `"processing"` lease recovery, retry exhaustion transitioning to `"failed"`, cooperative cancellation, and `DELETE /visits/{id}` storage cleanup.
- **Resolution Status:** Resolved (`supabase/migrations/003_security_jobs_audit.sql` `assessment_jobs`, `backend/jobs.py` `JobManager`, `POST /visits/{id}/cancel`, `DELETE /visits/{id}`; verified in `test_security_and_jobs.py` & `upgrade-regression.mjs`).

### SG-007 — Service-role RLS bypass, unverified clinician accounts, and missing audit/consent/retention controls
- **Severity:** P1 · **Classification:** Confirmed Defect
- **Affected Files:** `backend/store.py:21-23`, `backend/main.py:60-65, 190-209`, `supabase/migrations/001_core.sql`, `supabase/migrations/002_api_writes.sql`
- **Evidence:** Backend uses `SUPABASE_SERVICE_ROLE_KEY` (`BYPASSRLS`) and accepts any Supabase Auth user (`auth.users`) without checking email verification or clinician provisioning. No audit log tracks views/reviews/deletes; `reviewed` and `notes` lack `reviewed_by`/`reviewed_at` provenance; `consent_at` is not recorded locally or linked to consent version/withdrawal; SQL `ON DELETE CASCADE` on `patients` leaves Storage objects orphaned if triggered outside `erase()`.
- **Root Cause:** Initial prototype schema omitted governance, clinician provisioning, audit trails, and retention lifecycle tables.
- **User Impact:** Any user with signup access could operate clinician workflows; lack of access/review auditability; orphaned recordings on cascade delete.
- **Proposed Correction:** Enforce `email_confirmed_at` and configurable clinician role/allowlist verification (`REQUIRE_CLINICIAN_ROLE` + `clinician_profiles` table), add migration `003_security_jobs_audit.sql` with `audit_logs`, `consent_records`, `assessment_jobs`, `reviewed_by`/`reviewed_at`, and `retention_until`, preserve strict RLS policies, and record audit events for patient/visit/video/review/delete actions without logging PHI.
- **Test Requirements:** Expanded PGlite isolation tests (`anon` denied, cross-owner `SELECT`/`INSERT`/`UPDATE`/`DELETE` denied, `CHECK` constraints, new tables protected) + API tests for unconfirmed/non-clinician rejection (`403`) and audit log recording.
- **Resolution Status:** Resolved in codebase & offline SQL checks (`003_security_jobs_audit.sql`, `is_verified_clinician`, `audit`, `withdraw-consent`, `7/7` PGlite checks passed; hosted Supabase provisioning & compliance audits remain deployment steps).

### SG-008 — Missing video container/MIME pairing, rotation fragility, and unhandled decode edge cases
- **Severity:** P1 · **Classification:** Confirmed Defect
- **Affected Files:** `backend/main.py:148-155`, `backend/vision/pose.py:51-86`, `backend/biomechanics/tug.py:12-60`
- **Evidence:** `upload()` accepts `video/webm` paired with `ftyp` magic bytes (`mp4`) and vice versa; `pose.py:62` indexes `container.streams.video[0]` without checking empty stream list (`IndexError`); `pose.py:81` checks `getattr(f, "rotation", 0)` and uses `np.rot90` (counterclockwise vs stream display-matrix rotation); `pose.py:72,78` omit `"frames"` key on non-monotonic/`>90s` rejections; `tug.py` lacks direct-call guards for `line == chair` division by zero, `t[0] > cue`, and single-frame sustained window at >0.12s frame intervals.
- **Reproduction:** Upload a valid `ftyp` file labeled `video/webm` or an audio-only `.mp4` container; or call `tug.analyse` with `line == chair`.
- **Root Cause:** Relied on loose 4-byte prefix matching and optimistic PyAV/trace assumptions.
- **User Impact:** Confusing `"failed"` uploads, mismatched `Content-Type` headers on playback, and misoriented portrait videos.
- **Proposed Correction:** Validate MIME-to-container pairing and video stream presence via PyAV during upload; handle stream rotation/side-data cleanly (`cv2.rotate` clockwise/CCW mapping); return consistent rejection payloads; guard `tug.analyse` invariants.
- **Test Requirements:** Unit tests for MIME/magic mismatch (`415`), audio-only container rejection, rotated frame handling, `tug.analyse` zero-span/non-monotonic/out-of-bounds cue safety.
- **Resolution Status:** Resolved (`backend/main.py` `_probe_upload`, `backend/vision/pose.py` rotation/dark-frame guards, `backend/biomechanics/tug.py` monotonic/span/cue/2-frame checks; verified in `test_tug.py`, `test_inference.py`, `test_security_and_jobs.py`).

### SG-009 — High-contrast light mode breaks workspace sidebar & CTA button contrast
- **Severity:** P1 · **Classification:** Confirmed Defect (observed in `axe-core`)
- **Affected Files:** `web/src/app/style.css:10, 851`, `web/src/app/dashboard.css:22-35, 86, 490-520, 626`
- **Evidence:** In `html.light.contrast`, `.light:not(.contrast) .spark` stops matching, causing `.spark .rail` to revert to `#10161d` while `.light .spark` sets `--text: #101b15`, yielding `1.88–4.02:1` dark-on-dark contrast on sidebar buttons (12–14 `axe` violations). Simultaneously `--cta` falls back to `#57E5C0` mint while `button:not(.ghost)` forces white text (`~1.55:1`).
- **Reproduction:** Open `/workspace`, enable `High contrast` in Settings in light theme, and inspect sidebar and active buttons.
- **Root Cause:** Light theme tokens are split between `.light .spark` and `.light:not(.contrast) .spark` without a dedicated `.light.contrast .spark` block.
- **User Impact:** High-contrast accessibility setting makes workspace navigation and buttons illegible in light mode.
- **Proposed Correction:** Define explicit high-contrast `.light.contrast .spark` and `.contrast .spark` token overrides with `>= 7:1` contrast across sidebar, surfaces, borders, and CTAs.
- **Test Requirements:** `axe-core` scan on `/workspace` and `/workspace#Live-Detection` in `light-contrast` and `dark-contrast` modes passing with 0 contrast violations.
- **Resolution Status:** Resolved (`web/src/app/dashboard.css` & `style.css` explicit high-contrast tokens; `0` `axe-core` violations on `/workspace` and `#Live-Detection`).

### SG-010 — Homepage `axe-core` violations (`aria-hidden-focus` & color contrast) and `1024px` overflow
- **Severity:** P1 · **Classification:** Confirmed Defect (observed in `baseline-prod` & `axe-core`)
- **Affected Files:** `web/src/app/movement-charts.tsx:41-81`, `web/src/app/lab.css:120-137, 224, 300-346`, `web/src/app/figure.css:190-191`, `web/src/app/style.css:98`
- **Evidence:** `axe-core` flagged `aria-hidden-focus` on `.movement-preview` (`Recharts` renders focusable elements inside `aria-hidden="true"`), `color-contrast` across dark/light/mobile views (`.ghost.btn` in dark mode, scroll-reveal `opacity: 0.35` on `#how`/`#pose` sections when measured at scroll `y=0`, and `#pose` / `.motion-lab` focus outline `#26b69b` < 3:1). `baseline-prod` also measured a **351px horizontal overflow at `1024px`** caused by `DIV.recharts-wrapper` inside `.tiles > a`.
- **Root Cause:** Embedding `Recharts` `ResponsiveContainer` inside an `aria-hidden` hero tile without `min-width: 0`/static SVG, low-contrast `.ghost.btn` / focus colors, and initial `opacity: 0.35` scroll-timeline keyframes.
- **User Impact:** Screen readers trap focus on hidden decorative SVG; horizontal scrollbar appears at `1024px` tablet/laptop width; unnecessary Recharts JS loads eagerly on `/`.
- **Proposed Correction:** Replace the decorative hero sparkline/ring in `MovementPreview` with a lightweight non-focusable inline SVG (`min-width: 0`), dynamically import `Metrics` Recharts below the fold, fix `.ghost.btn` and `figure.css` focus contrast, and adjust scroll reveal / card contrast to maintain >= 4.5:1 text contrast at all scroll positions.
- **Test Requirements:** Zero `axe-core` violations across `/` in `light`, `dark`, `light-contrast`, and `375px`; zero horizontal overflow across all 9 target widths (`320`–`1920px`).
- **Resolution Status:** Resolved (`web/src/app/movement-charts.tsx` pure SVG previews, dynamic `metrics-chart.tsx`, `lab.css`/`style.css`/`figure.css` fixes; verified `0` `axe-core` violations across all 4 modes & `0 px` overflow across `320–1920px`).

### SG-011 — Duplicate React key console error in `/documentation` handbook
- **Severity:** P1 · **Classification:** Confirmed Defect (observed in browser console & DevTools pill)
- **Affected Files:** `web/src/app/[topic]/handbook.tsx:100-118`
- **Evidence:** `chapters` (`id: "plans"`) maps `...Object.entries(modes)` (which produces key `"CDC chair stand"`) and appends a manual row `["CDC chair stand", ...]`, triggering React error `"Encountered two children with the same key ... CDC chair stand"`.
- **Reproduction:** Open `/documentation` in dev mode and inspect browser console / Next DevTools indicator.
- **Root Cause:** Both the dynamic mode entry and the explanatory row share identical `term` strings used as `key={term}`.
- **User Impact:** Console errors and potential React reconciliation issues on `/documentation`.
- **Proposed Correction:** Rename the explanatory row label (e.g., `"CDC 30-second protocol"`) or key rows with `${term}-${rowIndex}`.
- **Test Requirements:** Playwright console-error check across `/documentation` verifying 0 React warnings/errors.
- **Resolution Status:** Resolved (`web/src/app/[topic]/handbook.tsx` unique key label; `0` console/React errors in `post_audit.mjs`).

### SG-012 — Workspace state, retry, duplicate-submission, and clinical review safety gaps
- **Severity:** P1 · **Classification:** Confirmed Defect
- **Affected Files:** `web/src/app/workspace/clinic.tsx`, `web/src/app/workspace/report.tsx`, `web/src/app/workspace/capture.tsx`, `web/src/app/workspace/overview.tsx`
- **Evidence:**
  1. `report.tsx:171-218` renders `Clinician observations` & `Save review` even on `"rejected"` and `"failed"` assessments (where no valid measurement exists), and lacks a `busy`/`disabled` guard against double clicks.
  2. `report.tsx:148-151` interpolates `metrics["Cue to standing (s)"]` and `metrics["Turn zone (s)"]` without null checks.
  3. `report.tsx:46-51` & `clinic.tsx:381-384` show load errors without a Retry button (`role="status"` instead of `role="alert"` in `report.tsx:48`).
  4. `clinic.tsx:224-228` calls `palette.current?.showModal()` without `!palette.current?.open`, throwing `InvalidStateError` if pressed twice, and shares `query` state with the toolbar search input.
  5. `clinic.tsx:368-377` user `<details>` menu stays open after clicking `Preferences` or pressing `Escape`.
  6. `capture.tsx` does not pre-validate `Math.abs(chair - line) >= 0.3`, `file.size <= 104857600`, or `0.4 <= cue < 90` before uploading 100 MiB, and leaves `cue` blank if `speechSynthesis` `onstart` fails.
  7. `clinic.tsx:549-560` lacks in-flight `busy` state during `Delete patient`, and doesn't surface cancel/delete controls for queued/failed individual visits.
  8. `clinic.tsx:180,255` excludes `"failed"` visits from `"Movement Analysis"` / Overview summary counts, and `overview.tsx` doesn't show failed visit status clearly.
  9. `clinic.tsx:41-49` flashes sign-in UI briefly before `onAuthStateChange` resolves in hosted mode; `api.ts` doesn't surface friendly 401 session-expired recovery.
- **Root Cause:** Incremental feature additions lacked unified async/error state guards and form pre-validation.
- **User Impact:** Clinician could double-submit reviews, attempt deleting during active jobs, upload invalid 100 MiB clips only to fail server-side, or get stuck on network errors without retry.
- **Proposed Correction:** Add loading/retry states, `busy` locks on `Save review` & `Delete`, hide clinical verification controls on rejected/failed records, add cancel/delete single-visit controls, pre-validate TUG setup client-side, isolate palette search state, guard `showModal()`, auto-close user menu, and add auth-checking initial state in hosted mode.
- **Test Requirements:** Frontend/E2E tests verifying retry states, duplicate-submit disabled states, `Capture` client-side validation (<30% path span, >100 MiB, invalid cue), and `Report` suppression of verification on rejected/failed records.
- **Resolution Status:** Resolved (`web/src/app/workspace/{clinic,capture,report,overview,api}.ts*`; verified in `upgrade-regression.mjs` including `!visit.result` cancelled/failed deletion controls).

### SG-013 — Live camera & accessibility bugs (`Switch camera`, `AudioContext`, `aria-live`, `finish()` stale state, `devicechange`)
- **Severity:** P1 · **Classification:** Confirmed Defect
- **Affected Files:** `web/src/app/live/live.tsx:158-164, 309-328, 574-600, 726-731, 771-813`, `web/src/app/workspace/detector.ts:119`
- **Evidence:**
  1. `live.tsx:586-591` `"Switch camera"` iterates unfiltered `devices` (including empty `deviceId`), unlike Settings (`live.tsx:637`).
  2. `live.tsx:159` calls `progress(row.mode, row.task, rows)` before `rows` state updates (misses newly completed row if checking total completion).
  3. `live.tsx:312` ignores async `ctx.resume()` rejection when starting countdown audio cue.
  4. `live.tsx:771` places `aria-live="polite"` around the ticking countdown/elapsed timer, announcing every second to screen readers, while `.guidance` (`live.tsx:532`) lacks `aria-live`.
  5. `live.tsx:728` `Checks` `connected` omits `INITIALISING_CAMERA`.
  6. `detector.ts:119` accesses `stream.getVideoTracks()[0]` unguarded and lacks `devicechange` handling.
- **Root Cause:** Local state timing, unawaited Web Audio API promise, and misplaced ARIA live region.
- **User Impact:** Multi-camera switching can misbehave, screen readers are flooded during timed trials, and silent audio failures can desync the "Start at the tone" prompt.
- **Proposed Correction:** Filter `d.deviceId` consistently, pass updated `nextRows` into `progress()`, await/handle `AudioContext.resume()` with visible fallback notice, scope `aria-live="polite"` strictly to `.guidance` & completion feedback (not 1s timer ticks), guard `getVideoTracks()[0]`, and listen to `devicechange`.
- **Test Requirements:** Unit/Playwright tests for `deviceId` filtering, countdown timer non-spam ARIA, camera disconnect (`onended`), and `visibilitychange` pause/early-stop.
- **Resolution Status:** Resolved in code (`web/src/app/live/live.tsx` & `web/src/app/workspace/detector.ts`); virtual-camera `srcObject` lifecycle verified in `upgrade-regression.mjs` (physical multi-lens device swaps & VoiceOver require manual hardware QA).

### SG-014 — AI assistant (`coach.py`) lacks fallback when Ollama is offline and lacks `"angles"`/`"tracking"` rules
- **Severity:** P2 · **Classification:** Confirmed Defect
- **Affected Files:** `backend/coach.py:27-89`, `web/src/app/live/live.tsx:954-1015`
- **Evidence:** `coach.py` defines regex rules for 6 of 8 tools (omitting `"angles"` and `"tracking"`). When Ollama (`127.0.0.1:11434`) is stopped or times out, `choose_tool()` raises `HTTP 503` without attempting deterministic keyword fallback, and response JSON doesn't clearly distinguish deterministic rule vs fallback vs LLM classification in UI.
- **Root Cause:** Regex routing was placed only before Ollama instead of also providing a deterministic fallback after Ollama failure.
- **User Impact:** Free-text questions about angles or tracking fail completely (`503`) whenever Ollama isn't running locally.
- **Proposed Correction:** Keep Ollama path for unmatched queries when running (preserving `test_coach`), add deterministic post-failure fallback rules covering `"angles"`, `"tracking"`, and safe `"unsupported"` default when Ollama is unavailable, add `source` metadata (`deterministic-rule`, `local-llm`, `deterministic-fallback`), make Ollama URL/model env-configurable (loopback-checked by default), and test prompt injection resistance.
- **Test Requirements:** Unit tests for Ollama offline deterministic fallback, prompt-injection attempts returning valid bounded tools without data leakage, and `240`-char limits.
- **Resolution Status:** Resolved (`backend/coach.py` deterministic `"angles"`/`"tracking"` rules, fallback, `"source"` field, prompt-injection tests in `test_security_and_jobs.py`).

### SG-015 — Print CSS hides visit lists & patient directory buttons; `.large` zoom clipping
- **Severity:** P2 · **Classification:** Confirmed Defect
- **Affected Files:** `web/src/app/style.css:291, 852`, `web/src/app/workspace/overview.tsx:218`, `web/src/app/workspace/records.tsx:186`, `web/src/app/workspace/clinic.tsx:517`, `web/src/app/workspace/report.tsx:335`
- **Evidence:** `@media print` in `style.css:291` sets `button { display: none !important; }`, hiding `.visitrow` and patient directory `<button>` items when printing Overview or Patient History and overriding `print:inline` on event jump buttons in `report.tsx:335`. `style.css:852` applies `font-size: 118%; zoom: 1.12;` on `html.large`, risking vertical clipping in `.live-records` (`calc(100dvh - 1px)`).
- **Root Cause:** Global `button` print hiding instead of `.no-print` / scoped action buttons, and compounded root zoom scaling.
- **User Impact:** Clinicians printing patient history or overview get blank visit/directory lists; large-text accessibility mode clips live workspace panels on smaller screens.
- **Proposed Correction:** Use `.no-print` or scoped selectors for interactive action buttons while keeping data rows (`button.visitrow`, `button.print:inline`) visible or mirrored cleanly for print; replace `zoom: 1.12` clipping risk with responsive font/spacing scale and scrollable `.live-records` fallback.
- **Test Requirements:** Playwright `@media print` check confirming timeline events and visit history remain visible in print mode, and overflow/clipping check in `html.large`.
- **Resolution Status:** Resolved (`web/src/app/style.css` & `live/studio.css`; verified `visitVisibleInPrint: true` in `post_audit.mjs`).

### SG-016 — SEO metadata, crawler routes, canonical URLs, JSON-LD, and error pages incomplete
- **Severity:** P2 · **Classification:** Confirmed Defect
- **Affected Files:** `web/src/app/testing/page.tsx`, `web/src/app/live/page.tsx`, `web/src/app/sitemap.ts`, `web/src/app/robots.ts`, `web/src/app/robot.txt/route.ts`, `web/src/app/llms.txt/route.ts`, `web/src/app/opengraph-image.tsx`, `web/src/app/[topic]/page.tsx`, `web/src/app/layout.tsx`
- **Evidence:**
  1. `/testing` exports no `metadata`, no `alternates.canonical`, no JSON-LD, and is omitted from `sitemap.ts` and `llms.txt`; `/testing` also renders `<article className="public">` with awkward pill-styled external `<a>` lists (`_testing-desktop-1440.png`).
  2. `/live` is `"use client"` with no `metadata` (`noindex` meta absent; HTTP 200 JS redirect).
  3. `/robot.txt/route.ts` creates a non-standard 308 redirect; `robots.ts` disallows `/api/` which does not exist in Next.js.
  4. `opengraph-image.tsx` omits `alt`, `size`, `contentType` exports and has mixed inline/flex text layout.
  5. `not-found.tsx` and `error.tsx` do not exist.
  6. CDC STEADI URL casing differs across files (`STEADI-Assessment-TUG-508.pdf` vs `steadi-assessment-tug-508.pdf`).
  7. Root `layout.tsx` lacks `WebSite` JSON-LD / explicit canonical handling documentation for child routes.
- **Root Cause:** Incremental route additions (`/testing`, `/live` redirect) skipped SEO checklist synchronization.
- **User Impact:** Search engines miss `/testing`, index/crawl inconsistencies arise around `/robot.txt` and `/live`, and 404/runtime errors use generic Next.js fallbacks.
- **Proposed Correction:** Standardize `/robots.txt` (remove `/robot.txt`), add `/testing` metadata/canonical/JSON-LD/layout + include in `sitemap.ts` and `llms.txt`, make `/live` server-rendered `noindex, nofollow` + redirect wrapper, add `not-found.tsx` & `error.tsx`, export `opengraph-image.tsx` metadata, unify CDC links, and document full SEO architecture in `docs/SEO*.md`.
- **Test Requirements:** Playwright/HTTP checks verifying HTTP status, `<link rel="canonical">`, `<meta name="robots">`, valid JSON-LD parsing, `/sitemap.xml`, `/robots.txt`, and `/llms.txt`.
- **Resolution Status:** Resolved (`testing/page.tsx`, `sitemap.ts`, `live/redirect.tsx`, `not-found.tsx`, `error.tsx`, removed `/robot.txt`, `llms.txt`, `next.config.mjs`; verified in `post_audit.mjs` & `upgrade-regression.mjs`).

### SG-017 — Hydration/SSR hazards, reduced-motion gaps, and accessibility component polish
- **Severity:** P2 · **Classification:** Confirmed Defect
- **Affected Files:** `web/src/app/layout.tsx:66-67`, `web/src/app/theme.tsx`, `web/src/app/stride-preview.tsx:27`, `web/src/components/OrbitImages.jsx`, `web/src/components/BlurText.tsx`, `web/src/components/AnimatedSelect.tsx`, `web/src/components/AnimatedList.jsx`, `web/src/components/AccordionGallery.tsx`, `web/src/app/figure.tsx`, `web/src/app/pathway-info.tsx`, `web/src/app/overview.tsx`
- **Evidence:**
  1. `theme.tsx` toggles `.light`/`.reduce`/`.contrast`/`.large`/`.plain` in `useEffect` (no pre-paint script), causing dark-mode FOUC; toggle lacks `aria-pressed`.
  2. `stride-preview.tsx` autoplays `<video autoPlay loop>` even under `prefers-reduced-motion: reduce` or `.reduce`.
  3. `OrbitImages.jsx` locks `.orbit-item` at `opacity: 0` on SSR when `data-intro` is set, uses `<div role="button">` with nested `alt` text, and `centerContent` sets `aria-live="off"`.
  4. `BlurText.tsx` & `AnimatedList.jsx` ignore app `.reduce` class; `BlurText` renders SSR `opacity: 0`.
  5. `AnimatedSelect.tsx` drops `<option disabled>` state and uses fragile `labels?.[0]?.firstChild?.textContent`.
  6. `figure.tsx` leaves floating `<span>` labels inside `role="group"` without `aria-hidden="true"`, and `figure.css` focus outline `#26b69b` fails 3:1 contrast on light surfaces.
  7. `pathway-info.tsx` `onClick` does not toggle tooltip closed on hover-capable devices.
  8. `overview.tsx:136` places `tabIndex={0}` on 30 individual bar chart divs instead of accessible summary/keyboard navigation.
- **Root Cause:** Third-party adapted animation components (`React Bits`) and bespoke widgets lacked unified reduced-motion and ARIA harmonization.
- **User Impact:** Motion sensitivity breaches, dark-theme flash, redundant/broken keyboard traps, and focus contrast failures.
- **Proposed Correction:** Add pre-hydration theme/accessibility class bootstrap script (compatible with `suppressHydrationWarning` for extensions), pause `StridePreview` autoplay on reduced motion, use semantic `<button>` and clean `aria-live` in `OrbitImages`/`Figure`, honor `.reduce` across `BlurText`/`AnimatedList`/`Figure`, fix `AnimatedSelect` disabled options & labeling, fix `PathwayInfo` toggle, and improve `Overview` bar chart accessibility.
- **Test Requirements:** Playwright tests verifying reduced-motion pauses `StridePreview` & `Figure`, `Theme` `aria-pressed`, `OrbitImages`/`AnimatedSelect`/`PathwayInfo` keyboard interactions, and zero `axe-core` violations.
- **Resolution Status:** Resolved (`layout.tsx` pre-paint theme script, `theme.tsx` `useSyncExternalStore` + `aria-pressed`, `stride-preview.tsx` pause, `OrbitImages`/`BlurText`/`AnimatedSelect`/`Figure`/`PathwayInfo`/`Overview`; verified in `post_audit.mjs` & `upgrade-regression.mjs`).

### SG-018 — FastAPI security headers, structured logging, error leakage, OpenAPI exposure & `/health`
- **Severity:** P2 · **Classification:** Confirmed Defect / Proposed Enhancement
- **Affected Files:** `backend/main.py:26-44`, `web/next.config.*` (missing)
- **Evidence:** `backend/main.py` lacks `X-Frame-Options` / `CSP` / `Referrer-Policy` / `Permissions-Policy` / `HSTS`, lacks a global exception handler (500s omit middleware headers and print raw tracebacks), leaves `/docs`/`/redoc`/`/openapi.json` exposed in hosted mode, has no `/health` or `/ready` endpoint, and configures no structured logging or request IDs. Next.js has no `next.config.mjs` (triggering parent lockfile warning and missing frontend security headers).
- **Root Cause:** Minimal FastAPI setup without production hardening middleware or Next.js configuration file.
- **User Impact:** Missing defense-in-depth HTTP headers, difficult debugging without request IDs, and unauthenticated OpenAPI schema exposure.
- **Proposed Correction:** Add `web/next.config.mjs` (`outputFileTracingRoot`, CSP compatible with MediaPipe WASM/camera, `Permissions-Policy`, `Referrer-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `X-Robots-Tag` on `/workspace` & `/live`); add security headers, global exception handler, PII-safe structured JSON logging (`X-Request-Id`), `/health` + `/ready`, and hosted OpenAPI toggle in `backend/main.py`.
- **Test Requirements:** API tests verifying security headers on 200/4xx/500 responses, `/health` & `/ready`, `X-Request-Id` propagation, and disabled OpenAPI in hosted mode unless enabled.
- **Resolution Status:** Resolved (`backend/main.py` headers, JSON logger, `/health`, `/ready`, OpenAPI toggle, global 500 handler; `web/next.config.mjs` CSP & headers; verified in `test_security_and_jobs.py` & `post_audit.mjs`).

### SG-019 — ML `retune.py` side-flip bug, `optical.mjs` single-output assumption, and asset checksum gaps
- **Severity:** P2 · **Classification:** Confirmed Defect
- **Affected Files:** `backend/ml/retune.py:40`, `web/src/components/pose/optical.mjs:55`, `scripts/assets.sh:6-15`, `.github/workflows/research-model.yml`
- **Evidence:** `retune.py:40` flips left/right markers (`z.flip(-1)`) without negating lateral coordinate channel 0; `optical.mjs:55` hardcodes `.data[1]` assuming dual-column tree probabilities; `scripts/assets.sh` pulls unpinned research URLs without checksums; ML release gates (`docs/benchmark.json`, `docs/mocap/evaluation.json`) remain failed (must remain isolated from clinical scoring).
- **Root Cause:** Experimental research scripts evolved rapidly without cross-checking augmentation sign conventions or universal ONNX output shapes.
- **User Impact:** Lateral inversion distortion in experimental 3D CNN tuning; brittle ONNX export compatibility; unverified integrity on optional research downloads.
- **Proposed Correction:** Fix channel-0 negation in `retune.py` (without altering archived reports), support 1D and 2D probability outputs in `optical.mjs`, document asset checksums/warnings in `scripts/assets.sh`, and preserve strict isolation of experimental ML models.
- **Test Requirements:** Unit tests for `retune` lateral flip sign correctness and `optical.mjs` 1-output vs 2-output ONNX handling; keep `test_exercise.py`, `test_mocap.py`, `network.mjs`, `optical.mjs` passing.
- **Resolution Status:** Partially Resolved — Research Isolated (`retune.py` channel-0 negation & `optical.mjs` `.data.at(-1)` fixed and verified; ML release gates remain unmet/blocked by policy; optional research downloads in `scripts/assets.sh` remain unpinned beyond SHA-256 on `pose.task` and `model.safetensors`).

### SG-020 — Missing application CI, Docker `web/public` omission, `pyproject.toml` test path, and dead code/metadata
- **Severity:** P2/P3 · **Classification:** Confirmed Defect / Proposed Enhancement
- **Affected Files:** `.github/workflows/`, `.dockerignore:14`, `web/Dockerfile`, `web/package.json`, `pyproject.toml`, `web/src/components/ui/button.tsx`, `web/src/components/{analysis,assistant,layout,patients,shared}`, `web/src/app/style.css`, `web/src/app/lab.css`
- **Evidence:**
  1. `.dockerignore:14` excludes `web/public/`, causing `web/Dockerfile` builds to omit `guide/`, `faq/`, `metrics/`, `medical-lines.svg`, and icons.
  2. `pyproject.toml` omits `pythonpath = ["."]`, causing direct `.venv/bin/pytest` runs to fail collection with `ModuleNotFoundError: No module named 'backend'`.
  3. `web/package.json` has `"name": "web"`, empty `"description"`/`"keywords"`, `"ISC"` placeholder, no `"type": "module"` (triggering Node warnings), and no `"test"` / `"typecheck"` scripts.
  4. Five empty directories exist under `web/src/components/`; `web/src/components/ui/button.tsx` and ~14 CSS classes in `style.css` / `lab.css` are unused; `web/public/clinician.jpg` is unreferenced.
  5. Only `research-model.yml` exists in `.github/workflows/`; no application CI checks lint, typecheck, build, pytest, PGlite, Playwright, or docs links.
- **Root Cause:** Repository scaled from rapid prototyping without container build verification or unified CI workflow.
- **User Impact:** Docker web build misses public images/SVGs; `pytest` fails without `python -m`; contributors lack standard test scripts and CI feedback.
- **Proposed Correction:** Fix `.dockerignore` (`web/public/vision/` excluded, rest of `web/public/` kept), add `pythonpath = ["."]` to `pyproject.toml`, update `web/package.json` metadata/scripts/`"type": "module"`, remove empty dirs & verified dead code/styles, and add `.github/workflows/ci.yml`.
- **Test Requirements:** Direct `.venv/bin/pytest`, `npm test`, `npm run typecheck`, `npm run build`, and Docker context file verification.
- **Resolution Status:** Resolved (`pyproject.toml`, `web/package.json`, `.dockerignore`, `web/Dockerfile`, `.github/workflows/ci.yml`, dead CSS/dirs removed; Docker runtime build unexecuted locally since `docker` binary is unavailable).

### SG-021 — Outdated documentation, missing diagrams, and incomplete SEO/operations/architecture docs
- **Severity:** P2 · **Classification:** Confirmed Defect / Proposed Enhancement
- **Affected Files:** `README.md`, `docs/*.md`, missing `docs/architecture/`, `CONTRIBUTING.md`, `SECURITY.md`
- **Evidence:**
  - `docs/workbench.md:37` erroneously states `"The layout loads Work Sans locally"` (actually DM Sans + Inter), `line 17` misstates 30s timeout auto-retry, and `line 7` references `/live` direct tabs.
  - `docs/verification.md:25,61,77` reports `20` Python tests instead of `26` (now expanding further).
  - `docs/measurements.md` omits 4 of 6 live modes implemented in `live/engine.ts`.
  - `docs/exercise-model.md:32` cites an Unsplash portrait no longer rendered in `web/src/`.
  - `handbook.tsx:269,277` describes a 3D CNN linking to `retune.md` while `research-report.md` selected Extra Trees.
  - `README.md` lacks architecture/workflow Mermaid diagrams; `docs/` lacks central index, API/DB/Security/Privacy/Deployment/Testing/Performance/SEO/Clinical-Limitations/Changelog/Roadmap docs and the 15 architecture diagrams.
- **Root Cause:** Codebase evolved faster than manual documentation updates.
- **User Impact:** Developers and evaluators receive inaccurate font/route/test/mode details and lack architectural/security/SEO reference docs.
- **Proposed Correction:** Synchronize all existing `docs/*.md` files (preserving archived ML findings verbatim), create `docs/architecture/` with 15 validated Mermaid diagrams, create missing docs (`docs/README.md`, `ARCHITECTURE.md`, `API.md`, `DATABASE.md`, `SECURITY.md`, `PRIVACY.md`, `DEPLOYMENT.md`, `TESTING.md`, `PERFORMANCE.md`, `SEO.md`, `SEO-AUDIT.md`, `CONTENT-STRATEGY.md`, `AI-DISCOVERABILITY.md`, `CLINICAL-LIMITATIONS.md`, `CHANGELOG.md`, `ROADMAP.md`, `CONTRIBUTING.md`, root `SECURITY.md`), and rewrite root `README.md`.
- **Test Requirements:** Automated link checker and Mermaid syntax verification across all Markdown and diagram files.
- **Resolution Status:** Resolved (`README.md`, 15 Mermaid diagrams in `docs/architecture/`, synchronized existing docs, new docs under `docs/`, `CONTRIBUTING.md`, `SECURITY.md`; verified by `node scripts/validate-docs.mjs`).

---

## Summary by Priority

| Priority | Count | IDs |
|---|---|---|
| **P0 (Critical)** | 4 | SG-001, SG-002, SG-003, SG-004 |
| **P1 (High)** | 9 | SG-005, SG-006, SG-007, SG-008, SG-009, SG-010, SG-011, SG-012, SG-013 |
| **P2 (Medium)** | 7 | SG-014, SG-015, SG-016, SG-017, SG-018, SG-019, SG-020 (partial), SG-021 |
| **P3 (Low)** | 1 | SG-020 (dead code & metadata) |
