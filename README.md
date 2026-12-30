# StrideGuard

**Multi-role movement assessment research platform** combining on-device browser pose tracking (`MediaPipe Pose Landmarker`), asynchronous Timed Up and Go (TUG) video review (`FastAPI` + `PyAV`), owner-scoped `Supabase` persistence, and isolated experimental movement recognition research.

> **Research & Clinical Safety Notice**
> StrideGuard is a software **research prototype**. It does **not** hold regulatory clearance (FDA/CE/CDSCO), does **not** diagnose Parkinson's disease, stroke, frailty, or fall risk, and does **not** replace an independent physical stopwatch or qualified clinical judgment. Experimental ML models remain strictly isolated from clinical reporting ([Clinical Limitations](docs/CLINICAL-LIMITATIONS.md)).

---

## Guided sessions

[Workspace guide, diagrams, screenshots and setup](docs/guided/README.md) · [Clinical reports](docs/mobility/README.md)

Choose a clinician, personal, trainer, guardian or research workspace. A guided checklist can accept a local camera or a phone video stream. Saved clinical reports require an approved account. Guardian observations remain local. Use only fictional information.

Apply migrations through **005_guided.sql** before upgrading the hosted services. Google OAuth, relay networking and real-device testing require external setup. The existing exercise models have not been retrained.

## Quick Start (Local Loopback Demo)

1. **Fetch runtime pose assets** (optional `research` flag adds historical pose comparison test clips):
   ```sh
   sh scripts/assets.sh
   ```
2. **Backend (Python 3.11+ venv):**
   ```sh
   python3.11 -m venv .venv
   .venv/bin/pip install -r backend/requirements-dev.txt
   STRIDEGUARD_ENV=development STRIDEGUARD_DEMO_MODE=true .venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000
   ```
3. **Frontend (Node 24+):**
   ```sh
   npm ci --prefix web
   npm run assets --prefix web
   NEXT_PUBLIC_DEMO_MODE=true NEXT_PUBLIC_API=http://127.0.0.1:8000 npm run dev --prefix web
   ```
4. Open [http://localhost:3000](http://localhost:3000) for public educational guides or [http://localhost:3000/workspace](http://localhost:3000/workspace) for the loopback demo workspace (`STRIDEGUARD_DEMO_MODE=true` is opt-in and restricted to loopback clients; production builds fail closed by default).

---

## Problem Statement & Objectives

Video-assisted mobility assessments often blur the line between unvalidated consumer pose overlays and repeatable clinical workflows. StrideGuard addresses this gap with clear engineering and safety separation:

- **Ephemeral vs. Stored Boundaries:** Real-time camera trials in Live Detection execute entirely in browser memory with zero video retention, while consented recorded TUG clips follow explicit upload validation, durable job processing, owner isolation, and clinician sign-off.
- **Deterministic Biomechanical Guards:** TUG phase timing enforces timestamp monotonicity, rotation normalization, dark-frame rejection, single-person checks, and independently verified manual Go cue confirmation.
- **Research Integrity Isolation:** Offline ML training pipelines (`backend/ml/`, `docs/mocap/`) document unmet generalization criteria transparently without influencing any patient score.

### Intended Users

- Rehabilitation and mobility researchers prototyping standardized TUG video capture and error-analysis tooling.
- Supervising clinicians and biomedical engineers inspecting 2D pose evidence alongside manual stopwatch timings.

---

## Feature Overview

- **Public Educational Portal (`/` & `/[topic]` & `/testing`):** Explaining TUG protocols, CDC 30-second chair stand bands, projected pose kinematics, camera framing ergonomics, clinical boundaries, and verification evidence with dark/light/high-contrast theme support and reduced-motion respect.
- **Live Camera Detection (`/workspace#Live-Detection`):** Real-time browser MediaPipe tracking across 33 landmarks, 6 timed modes (`Chair stand`, `Knee bend`, `Arm raise`, left/right `Seated march`, `CDC 30s chair stand`), in-tab printable `Session report`, display overlays (`Original`, `Skeleton`, `Skeleton only`, `Angles`, `Trails`), and quality monitors.
- **Clinician Assessment Workspace (`/workspace`):** Patient directory, Search (`Ctrl/Cmd + K`), `New Assessment` guided 5-step consent & webcam/file capture, durable server processing status tracking (`queued` -> `processing` -> `complete`/`rejected`/`failed`/`cancelled`), synchronized video + chart evidence inspector (`206 Partial Content` range seeking), manual clinician confirmation, audit logs, consent withdrawal, and print-ready PDF exports.
- **Optional Local AI Assistant (`/coach`):** Rule-filtered local Ollama (`qwen2.5:0.5b`) Q&A constrained to active browser measurements on loopback only; automatically disabled in hosted deployments (`404`).

---

## Verified Application Screenshots

| Public Home (Desktop `1440px`) | Public Home (Mobile `375px`) |
| :---: | :---: |
| ![StrideGuard Public Home Desktop](docs/screenshots/home-desktop.png) | ![StrideGuard Public Home Mobile](docs/screenshots/home-mobile.png) |

| Clinician Workspace Overview | Live Camera Detection |
| :---: | :---: |
| ![Clinician Workspace Overview](docs/screenshots/workspace-overview.png) | ![Live Camera Detection Studio](docs/screenshots/live-detection.png) |

| Technical Documentation Guide |
| :---: |
| ![Technical Documentation Page](docs/screenshots/documentation.png) |

---

## System Architecture

```mermaid
flowchart LR
  Clinician["Clinician / Researcher"] -->|"HTTPS / Loopback Browser"| Web["Next.js Web Application"]
  Supervisor["Trained Supervisor + Participant"] -->|"Live Camera / Recorded Video"| Web
  Web -->|"Public Guides & Metadata"| Crawlers["Search & AI Crawlers"]
  Web -->|"Auth Session (JWT)"| SupaAuth["Supabase Auth"]
  Web -->|"Authenticated REST & Range Video"| Api["FastAPI Backend & Job Worker"]
  Api -->|"Service-Role Queries & Jobs"| SupaDb["Supabase PostgreSQL (RLS)"]
  Api -->|"Private Video Stream"| SupaStore["Supabase Storage (recordings bucket)"]
  Api -->|"Local Demo Intent Routing Only"| Ollama["Local Ollama (qwen2.5:0.5b)"]
  Researcher["ML Researcher (Offline)"] -->|"Training & Parity Scripts"| Research["Offline ML Lab (PyTorch / ONNX / sklearn)"]
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the full suite of 15 Mermaid diagrams under [docs/architecture/](docs/architecture/).

---

## End-to-End Assessment Workflow

```mermaid
stateDiagram-v2
  [*] --> queued : "POST /patients/{id}/visits (202)"
  queued --> processing : "Worker claims job lease"
  queued --> cancelled : "POST /visits/{id}/cancel"
  processing --> queued : "Stale lease reclaimed or transient error (attempts < max)"
  processing --> complete : "Pose + 6-phase TUG checks pass"
  processing --> rejected : "Quality gate or TUG phase check fails"
  processing --> failed : "Validation error, timeout, or retries exhausted"
  processing --> cancelled : "POST /visits/{id}/cancel"
  complete --> complete : "PATCH /visits/{id} (reviewed=true/false + notes)"
  rejected --> rejected : "PATCH /visits/{id} (notes only, reviewed=false)"
  cancelled --> [*] : "DELETE /visits/{id} or withdraw-consent"
  failed --> [*] : "DELETE /visits/{id} or withdraw-consent"
  complete --> [*] : "DELETE /visits/{id} or DELETE /patients/{id}"
  rejected --> [*] : "DELETE /visits/{id} or DELETE /patients/{id}"
```

1. **Consent & Setup:** Operator confirms informed participant consent, physical `3 m` distance markers (`>= 30%` image width), and supervision readiness before capture or MP4/WebM/MOV upload (`<= 100 MiB`, `<= 90 s`, `<= 9 MP`).
2. **Queued Validation & Processing:** FastAPI validates the media container via PyAV, logs consent (`consent_records`), persists an `assessment_jobs` item, and dispatches `JobManager` (`ThreadPoolExecutor`, 15s heartbeats, stale lease recovery on restarts).
3. **Biomechanics & Clinical Sign-Off:** `Pose` + `TUG` compute phases (`Standing`, `Walking out`, `Turn`, `Returning`, `Sitting`) and step heuristics. Only `complete` assessments reviewed by a verified clinician under the older-adult flag surface the STEADI `>= 12 s` notice.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js `16.5.3` (App Router, React `19.3`), TypeScript `6.0`, Tailwind CSS v4, custom CSS tokens |
| **Browser Vision** | `@mediapipe/tasks-vision` `1.5.0`, Web Canvas API, dynamic chart imports (`recharts` `3.11`) |
| **Backend API & Worker** | FastAPI `0.170`, Uvicorn, Python `3.11+`, PyAV (`av` `18.1`), MediaPipe `1.5.0`, OpenCV `5.1`, NumPy/SciPy |
| **Database & Auth** | Supabase (`Auth`, PostgreSQL with RLS & composite FK isolation, private Storage bucket `recordings`) |
| **Local AI Assistant** | Optional loopback Ollama client (`qwen2.5:0.5b` default) with deterministic rule fallback (`backend/coach.py`) |
| **Offline ML Lab** | scikit-learn, PyTorch, XGBoost, ONNX Runtime (`backend/ml/`, `docs/mocap/`) |
| **Quality & Testing** | `pytest`, `ruff`, embedded `PGlite` (`supabase/tests`), Node assertions, Playwright + `@axe-core/playwright` |

---

## Computer Vision Pipeline

```mermaid
flowchart TD
  Start["User Clicks Enable Camera"] --> Perm["navigator.mediaDevices.getUserMedia"]
  Perm -->|"Denied / Missing / Busy"| Err["Stage: ERROR + Alert + Cleanup"]
  Perm -->|"Stream Active"| Track["Bind track.onended & devicechange"]
  Track --> InitModel["Load WASM & PoseLandmarker (GPU -> CPU Fallback, 30s Timeout)"]
  InitModel -->|"Timeout / Missing /vision"| Err
  InitModel -->|"Ready"| Loop["rVFC / rAF Frame Loop (Throttled 10–30 FPS)"]
  Loop --> Light{"Mean RGB >= 35?"}
  Light -->|"No"| Degraded["Status: Increase lighting"]
  Light -->|"Yes"| Detect["model.detectForVideo"]
  Detect --> Count{"poses.length == 1?"}
  Count -->|"0"| NoPerson["Status: No participant detected"]
  Count -->|"> 1"| Multi["Status: Multiple people visible (Latch Trial Conflict)"]
  Count -->|"1"| Vis{"Key Landmarks >= 0.55 & Inside Frame?"}
  Vis -->|"No"| FullBody["Status: Full body needed"]
  Vis -->|"Yes"| Ready["Status: Full body visible + Projected Angles"]
  Ready -->|"Trial Active"| Counter["Counter.feed (0.14s Dwell + Hip Displacement)"]
  Degraded --> Render["Canvas Skeleton Overlay (Mirrored Text Correction)"]
  NoPerson --> Render
  Multi --> Render
  FullBody --> Render
  Counter --> Render
  Render -->|"Tab Hidden / Stop / Unmount"| Cleanup["Stop Tracks, Cancel Loop, Close Model, Clear Canvas"]
```

Live inference inspects luminance, landmark visibility (`>= 0.55`), single-person exclusivity, and dwell thresholds without storing video or interpolating invisible limbs ([Measurement Specification](docs/measurements.md)).

---

## Clinical Assessment Methodology & AI Assistant Architecture

- **Biomechanics methodology:** Monocular 2D knee flexion/extension, trunk vertical tilt, normalized hip route traversal `(hip_x - chair_x) / (line_x - chair_x)`, tentative step asymmetry/cadence, CDC STEADI TUG (`>= 12 s` review gate), and CDC 30-Second Chair Stand sex/age reference comparisons triggered strictly on verified manual counts ([Measurements](docs/measurements.md)).
- **AI assistant architecture:** `POST /coach` operates solely in explicit loopback demo mode (`404` when hosted), filters prompt injection, constrains routing to 4 fixed tool intents (`summary`, `angles`, `tracking`, `safety`), tags answers (`source`), and falls back to deterministic rules when Ollama is offline ([Diagram 10](docs/architecture/ai-assistant.md)).

---

## Database & Security Architecture

```mermaid
erDiagram
  AUTH_USERS ||--o| CLINICIANS : "provisioned as"
  AUTH_USERS ||--o{ PATIENTS : "owns"
  AUTH_USERS ||--o{ AUDIT_LOGS : "generates"
  AUTH_USERS ||--o{ ASSESSMENT_JOBS : "owns"
  PATIENTS ||--o{ ASSESSMENTS : "has (owner, patient)"
  PATIENTS ||--o{ CONSENT_RECORDS : "scoped to (owner, patient)"
  ASSESSMENTS ||--o{ CONSENT_RECORDS : "attested by"
  ASSESSMENTS ||--|| ASSESSMENT_JOBS : "processed by"

  AUTH_USERS {
    uuid id PK
  }
  CLINICIANS {
    uuid user_id PK
    text role
    timestamptz verified_at
    timestamptz created_at
  }
  PATIENTS {
    uuid id PK
    uuid owner FK
    text label
    text history
    timestamptz created_at
  }
  ASSESSMENTS {
    uuid id PK
    uuid owner FK
    uuid patient FK
    timestamptz created_at
    timestamptz consent_at
    jsonb setup
    text status
    jsonb result
    text notes
    boolean reviewed
    uuid reviewed_by FK
    timestamptz reviewed_at
    timestamptz cancelled_at
    timestamptz retention_until
  }
  CONSENT_RECORDS {
    uuid id PK
    uuid owner
    uuid patient FK
    uuid assessment FK
    text consent_version
    boolean granted
    timestamptz granted_at
    timestamptz withdrawn_at
  }
  AUDIT_LOGS {
    uuid id PK
    uuid owner FK
    text action
    text resource_type
    uuid resource_id
    jsonb detail
    timestamptz created_at
  }
  ASSESSMENT_JOBS {
    uuid id PK
    uuid assessment_id UK
    uuid owner FK
    jsonb setup
    text status
    integer attempts
    integer max_attempts
    text lease_owner
    timestamptz lease_expires_at
    timestamptz next_run_at
    text idempotency_key
    text last_error
    timestamptz created_at
    timestamptz updated_at
  }
```

- **Fail-closed defaults:** Hosted servers reject requests without valid Supabase JWTs; clinical endpoints always check trusted professional approval separately from personal access.
- **Explicit owner & FK scoping:** Composite foreign keys `(owner, patient)` block cross-account linking even across service-role writes.
- **Streaming & token security:** Chunks (`256 KiB`) enforce container/PyAV bounds prior to persistence; replay uses short-lived signed HMAC `playback_token` URLs with HTTP `206` ranges. Full controls documented in [docs/SECURITY.md](docs/SECURITY.md) & [docs/PRIVACY.md](docs/PRIVACY.md).

---

## Repository Structure

```text
strideguard/
├── README.md
├── CONTRIBUTING.md
├── SECURITY.md
├── compose.yaml                  # Hardened local/proxy Docker Compose stack (non-root, 127.0.0.1 bind)
├── .env.example                  # Explicit fail-closed environment template
├── pyproject.toml                # Ruff & pytest configuration
├── backend/
│   ├── main.py                   # FastAPI app, streaming uploads, range playback, boundary checks
│   ├── store.py                  # Supabase Postgres/Storage + loopback local store, audit & job SQL
│   ├── jobs.py                   # Durable JobManager (leases, heartbeats, retries, cancellation)
│   ├── coach.py                  # Prompt-injection-resistant local Ollama / deterministic tool router
│   ├── demo.py                   # CLI squat demo generator (requires explicit demo env)
│   ├── vision/pose.py            # PyAV decoding, rotation handling, luminance & MediaPipe quality gates
│   ├── biomechanics/tug.py       # Timed Up and Go phase segmentation & step interval metrics
│   ├── ml/                       # Isolated offline model training, optical mocap & tuning scripts
│   └── tests/                    # 34 backend unit, API, security, job recovery & TUG tests
├── web/
│   ├── next.config.mjs           # CSP headers, X-Robots-Tag noindex boundaries, tracing root
│   ├── src/app/                  # Public pages, /testing, /[topic], /workspace, /live redirect, SEO routes
│   ├── src/components/           # Camera stage, joint geometry, optical ONNX adapter, shared UI
│   └── tests/                    # Unit specs & Playwright E2E/accessibility/regression scripts
├── supabase/
│   ├── migrations/               # 001_core.sql, 002_api_writes.sql, 003_security_jobs_audit.sql, 004_mobility.sql, 005_guided.sql
│   └── tests/                    # Embedded PGlite runner (check.mjs) & SQL RLS assertions (verify.sql)
├── scripts/                      # assets.sh, research.sh, train-exercise.sh, validate-docs.mjs
├── docs/                         # Architecture, API, Database, Security, Privacy, SEO & 15 Mermaid diagrams
└── .github/workflows/            # ci.yml (app quality gates) & research-model.yml (parity/promotion gate)
```

---

## Installation & Configuration

### Prerequisites
- **Python:** `3.11+`
- **Node.js:** `24+` and `npm`
- **Optional Runtime Tools:** `ffmpeg` (re-encoding virtual-camera `.y4m` test fixtures), `Docker` + `Compose`, `Ollama` (loopback assistant)

### Environment Variable Reference (`.env.example`)
Copy `.env.example` to `.env` (and copy `NEXT_PUBLIC_*` entries to `web/.env.local` for standalone Next.js dev). Key settings (full table in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)):
- `STRIDEGUARD_ENV`: `development` or `production` (production disables demo fallback).
- `STRIDEGUARD_DEMO_MODE`: `"false"` by default; set `"true"` only in trusted local development.
- `NEXT_PUBLIC_DEMO_MODE`: `"false"` by default; bake `"true"` only for loopback demo builds.
- `NEXT_PUBLIC_API` / `NEXT_PUBLIC_SITE_URL` / `WEB_ORIGIN`: Explicit backend API URL, canonical public web origin, and allowed CORS origin.
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `MEDIA_TOKEN_SECRET`.

### Supabase Configuration
Apply migrations sequentially (`001_core.sql` -> `002_api_writes.sql` -> `003_security_jobs_audit.sql` -> `004_mobility.sql` -> `005_guided.sql`), create clinician rows in `public.clinicians` for authorized operators, and verify offline before pushing via:
```sh
npm ci --prefix supabase/tests
node supabase/tests/check.mjs
```

### Docker Deployment
`compose.yaml` runs `api` (`python:3.11-slim`, user `stride`, `mem_limit: 2g`) and `web` (`node:24-slim`, user `node`) bound to `127.0.0.1:8000` and `127.0.0.1:3000` behind a TLS reverse proxy enforcing HTTPS, HSTS, and `>= 100 MiB` upload caps. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## API Overview

Core routes exposed by `backend/main.py` (full payloads and headers in [docs/API.md](docs/API.md)):

- `GET /health`, `GET /ready`: Liveness and dependency readiness probes.
- `GET`, `POST /patients`, `DELETE /patients/{patient}`: Owner-scoped patient management.
- `GET /visits`, `POST /patients/{patient}/visits`, `GET /visits/{id}`: Paginated assessment history, streaming `202` upload with `Idempotency-Key`, and detailed TUG evidence.
- `GET /visits/{id}/video`: Authenticated byte-range (`206 Partial Content`) playback via bearer JWT or short-lived HMAC `playback_token`.
- `PATCH /visits/{id}`, `POST /visits/{id}/cancel`, `POST /visits/{id}/withdraw-consent`, `DELETE /visits/{id}`, `GET /audit`: Clinician review, job cancellation, consent purge, deletion, and PHI-scrubbed audit log queries.

---

## Testing & Verification

Run the unified verification checks from the repository root:

```sh
.venv/bin/ruff check backend
.venv/bin/pytest -v
node supabase/tests/check.mjs
npm run lint --prefix web
npm run typecheck --prefix web
npm run test:unit --prefix web
npm run build --prefix web
node scripts/validate-docs.mjs
```

Latest verified test outcomes (`34` Python tests, `7` PGlite database isolation assertions, `3` frontend unit specs, `6` E2E upgrade regression flows, and `0` `axe-core` / overflow defects across `7` routes) are recorded in [docs/TESTING.md](docs/TESTING.md) and [docs/verification.md](docs/verification.md).

---

## Research Findings & Performance Benchmarks

- **Experimental Exercise & Optical Mocap Models (Research-Only):**
  - Webcam v2 96-frame MLP ([docs/optimization-report.md](docs/optimization-report.md)): Scored `70.3%` F1 (`253` false positives — `251` Russian twists) on source-order held-out Kaggle rows; **fails** precision, recall, F1, specificity, accuracy, and balanced accuracy targets.
  - Optical 3D Marker Extra Trees ([docs/research-report.md](docs/research-report.md)): Scored `84.43%` internal F1 (`UI-PRMD`) and `85.80%` external F1 (`Zenodo`, calibrated on 3D markers — incompatible with 2D MediaPipe); **fails** multiple precision/specificity/recall release gates (`node web/tests/benchmark.mjs --gate` exits non-zero intentionally).
- **Local Production Web Lab Benchmarks ([docs/PERFORMANCE.md](docs/PERFORMANCE.md)):** Measured locally with Playwright Chromium (`1440x900` desktop): `/` warm load measured `640 ms` FCP/LCP and `0` CLS; dynamically code-splitting workspace/chart chunks cut JS transfer payloads by `~33.4–33.5%` on public guide (`/documentation`, `/timed-up-and-go`), `/testing`, and initial `/workspace` loads (`~450 KB -> ~299 KB`).

---

## Known Limitations, Privacy & Security, Roadmap

- **Limitations:** No clinical validation cohort, no real 3D metrology, browser camera tracking runs on the main thread, and voice/mobile hardware matrices require physical device QA ([docs/CLINICAL-LIMITATIONS.md](docs/CLINICAL-LIMITATIONS.md)).
- **Privacy & Security:** Fail-closed authentication, loopback-only demo isolation, consent/withdrawal logs, and short-lived playback tokens ([docs/SECURITY.md](docs/SECURITY.md), [docs/PRIVACY.md](docs/PRIVACY.md), [SECURITY.md](SECURITY.md)).
- **Roadmap:** Containerized out-of-process media sandbox, browser Web Worker pose loop, and prospective IRB-approved TUG validation ([docs/ROADMAP.md](docs/ROADMAP.md)).

---

## Contributing & License Information

- **Contributing:** See [CONTRIBUTING.md](CONTRIBUTING.md) for pre-PR check requirements and synthetic fixture guidelines.
- **License:** No root repository `LICENSE` file is currently committed (`web/package.json` is set to `UNLICENSED`, `"private": true`). Upstream open datasets and UI inspirations preserve their respective original licenses and attributions documented in [docs/dataset-card.md](docs/dataset-card.md), [docs/dataset-sources.md](docs/dataset-sources.md), and [docs/exercise-model.md](docs/exercise-model.md).

---

## Acknowledgments & References

- **CDC STEADI Timed Up and Go & 30-Second Chair Stand Protocols:** [STEADI TUG](https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-tug-508.pdf), [STEADI 30-Sec Chair Stand](https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-30sec-508.pdf)
- **Pose Landmarker & Runtimes:** [Google MediaPipe Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker), [ONNX Runtime Web](https://onnxruntime.ai/)
- **Optical & Comparison Datasets:** [UI-PRMD](https://www.idahofallshighered.org/vakanski/ui-prmd.html) (`PDDL 1.0`), [Synchronized Marker-based & Markerless Motion Capture Dataset](https://zenodo.org/records/18377667) (`CC BY 4.0`), [TensorFlow.js Pose Detection Fixtures](https://github.com/tensorflow/tfjs-models/tree/master/pose-detection/test_data)
- **UI & Design Attribution:** Palette and component inspirations referenced in [docs/exercise-model.md](docs/exercise-model.md).

See [production checks](docs/RELEASE.md) for authentication, schema compatibility and release gates.
