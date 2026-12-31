# StrideGuard

**Multi-role movement assessment & biomechanics research platform** combining in-browser pose tracking (`MediaPipe Pose Landmarker`), asynchronous Timed Up and Go (TUG) video review (`FastAPI` + `PyAV`), owner-scoped `Supabase` persistence, and an isolated orthogonal posture/gait/safety research pipeline.

> **RESEARCH ONLY — Not a Medical Diagnosis**
> StrideGuard is a software research prototype ([https://strideguard-gewx.vercel.app](https://strideguard-gewx.vercel.app)). It holds **no regulatory clearance** (FDA/CE/CDSCO), does **not** diagnose Parkinson’s disease, stroke, scoliosis, frailty, or fall risk, and does **not** replace an independent physical stopwatch or qualified clinician review. See [Clinical Limitations](docs/CLINICAL-LIMITATIONS.md).

**Quick Navigation:** [Quick Start](#quick-start-local-loopback-demo) · [Architecture Diagrams](#system--workflow-architecture) · [Camera Setup & Settings](#camera-setup-calibration--recording-settings) · [API Reference](#api-endpoints-reference) · [Evaluation & Limits](#evaluation-status--known-limitations) · [Documentation Index](docs/README.md) · [SEO Architecture](docs/SEO.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

---

## Core Capabilities & Orthogonal Separation Rule

StrideGuard separates temporary browser previews from consented clinical TUG recordings, and in research mode (`backend/ml/presence/`) keeps physical/mobility traits strictly orthogonal to acute safety threats so postural asymmetry or limping never escalates to threat alerts:

| Axis / Domain | Measured Output Values | Source Layer | Risk / Clinical Boundary |
|---|---|---|---|
| **Clinical TUG & Guided Sessions** | Ordered TUG phase timestamps, step cadence/asymmetry summary, `STANDARD` / `MODIFIED` / `INSUFFICIENT_TRACKING` applicability | `backend/biomechanics/tug.py`, `backend/mobility.py` | Manual stopwatch verification & approved clinician review required before STEADI `>= 12 s` notice |
| **Live Pose Monitoring (Browser)** | 33 MediaPipe landmarks, 2D joint angles, timed repetition counts (`Chair stand`, `Knee bend`, `Arm raise`, `Seated march`) | `web/src/app/live/engine.ts`, `workspace/detector.ts` | On-device browser memory only; zero video retained unless uploaded with explicit consent |
| **Research · Liveness (`is_live`)** | `true` / `false`, non-rigid sway entropy, 3D depth span, `artifact_type` (`printed_photo`, `mannequin`, `screen_replay`, `static_cutout`) | `backend/ml/presence/biomechanics.py` (`RESEARCH ONLY`) | Suppresses spoofed tracking (`risk_tier = NONE`); collapsed 3D bodies retain `is_live = true` |
| **Research · Posture Profile** | `neutral_upright`, `forward_stooped`, `lateral_tilt`, `shoulder_asymmetric`, `crouched_bending` | `backend/ml/presence/` (`RESEARCH ONLY`) | Carrying-load guard active; maps strictly to `NONE` or `INFO_ERGONOMIC` |
| **Research · Gait Symmetry** | `symmetrical`, `limping_asymmetric`, `shuffling_short_stride`, `freezing_pause`, `stationary` | `backend/ml/presence/` (`RESEARCH ONLY`) | Confidence-gated (`>= 60%` ankle visibility); maps to `NONE` or `ASSISTIVE_CHECK`, never acute alerts |
| **Research · Acute Risk Tier** | `standing_idle`, `normal_walk`, `normal_work_adl`, `fall_descent`, `fall_impact_ground`, `prolonged_inactivity`, `erratic_high_jerk`, `aggressive_interaction` | `backend/ml/presence/` (`RESEARCH ONLY`) | Only rapid vertical hip drop / prolonged ground stillness / high-jerk strikes trigger `CRITICAL_ALERT` or `HIGH_VERIFY` |

---

## System & Workflow Architecture

### Diagram 1 — System & Deployment Architecture (`Vercel Services + Supabase`)

```mermaid
flowchart LR
  Browser["Browser (Next.js App & MediaPipe)"] -->|"HTTPS / Page Routes"| Edge["Vercel Edge Proxy"]
  Edge -->|"Public Guides & SEO"| WebApp["Next.js App Router (web/)"]
  Browser -->|"Same-Origin /api/*"| WebProxy["Next.js Route Handler (/api/[...path])"]
  WebProxy -->|"Service Binding (BACKEND_URL)"| FastAPI["FastAPI Backend (backend/)"]
  Browser -->|"Direct Signed Upload (> 3.5 MB MP4/WebM)"| SupaStorage["Supabase Storage (recordings bucket)"]
  Browser -->|"Auth Session (JWT)"| SupaAuth["Supabase Auth"]
  FastAPI -->|"Service-Role Scoped Queries & Leases"| SupaDB["Supabase Postgres (RLS)"]
  FastAPI -->|"256 KiB Streaming Read / 2 MiB Range Playback"| SupaStorage
  FastAPI -->|"Local Demo Intent Filter Only"| Ollama["Loopback Ollama (qwen2.5:0.5b)"]
```

*End-to-end deployment topology showing same-origin API proxying via Vercel Service Bindings and direct-to-Supabase Storage signed uploads bypassing serverless request-body limits.*

### Diagram 2 — Direct Signed Upload & Serverless Video Processing Flow

```mermaid
sequenceDiagram
  actor Clinician
  participant Browser as "Browser (capture.tsx / report.tsx)"
  participant API as "FastAPI (backend/main.py)"
  participant Storage as "Supabase Storage (recordings)"
  participant DB as "Supabase Postgres + JobManager"

  Clinician->>Browser: Complete Intake, Consent, Supervision & TUG Recording
  alt "File > 3.5 MB in hosted Supabase mode"
    Browser->>API: "POST /patients/{id}/upload-url"
    API->>Storage: "Create signed upload URL ({owner}/pending/{upload_id})"
    API-->>Browser: "{mode: 'signed', upload_id, path, token}"
    Browser->>Storage: "PUT direct file upload (bypasses Vercel 4.5 MB limit)"
    Browser->>API: "POST /patients/{id}/visits/from-storage (Idempotency-Key)"
    API->>Storage: "Verify size <= 100 MiB & PyAV probe container"
    API->>Storage: "Move {owner}/pending/{upload_id} -> {owner}/{visit_id}"
  else "File <= 3.5 MB or local demo mode"
    Browser->>API: "POST /patients/{id}/visits (256 KiB streamed multipart)"
    API->>Storage: "Upload validated recording ({owner}/{visit_id})"
  end
  API->>DB: Save assessment (queued), consent_records, assessment_jobs, audit_logs
  API-->>Browser: "202 Accepted (visit id)"
  Browser->>API: "POST /visits/{id}/process (on Vercel serverless)"
  API->>DB: Claim job lease -> MediaPipe Pose + TUG checks -> save complete/rejected
  API-->>Browser: Orthogonal report & signed playback_token
```

*Sequence diagram of consent-gated video ingestion, direct Supabase signed upload for large recordings, container validation, and durable job execution across both local workers and Vercel serverless functions.*

### Diagram 3 — Computer Vision & Biomechanics Pipeline (`Live + Research`)

```mermaid
flowchart TD
  Input["Eye-Level / Tripod Video Input"] --> Resample["FPS Normalization & Rotation Check (30 Hz Canonical / PyAV)"]
  Resample --> Stage1["Stage 1: Person Detection / Bounding Box & Tracking"]
  Stage1 --> Stage2["Stage 2: 33-Landmark Pose Extraction & Format Harmonization"]
  Stage2 --> Gate{"Visibility >= 0.45–0.55 & Single Person & Luminance >= 35?"}
  Gate -->|No| Reject["Set LOW_RELIABILITY / Unscored Missing Status"]
  Gate -->|Yes| Norm["Pelvis-Centered (mid_hip) & Torso-Length Normalization"]
  Norm --> Liveness{"Liveness Check (Sway Entropy + Depth + Rigidity)"}
  Liveness -->|False| Spoof["Suppress Spoof / Static Cutout (risk_tier = NONE)"]
  Liveness -->|True| Extract["Windowed Kinematics: Posture Roll/Stoop, Gait Stance/Clearance, Fall Velocity & Jerk"]
  Extract --> TempCal{"Research Classifier + Gated High-Jerk Trigger?"}
  TempCal -->|Yes| Stage3B["Gated Stage 3B: Temporal / VideoMAE Verifier (HIGH_VERIFY)"]
  TempCal -->|No| Out["Emit Orthogonal Axes (Clinical TUG Kept Separate)"]
  Stage3B --> Out
```

*Multi-stage pose processing flow covering frame resampling, landmark visibility gating, spoof suppression, torso-normalized biomechanics extraction, and optional Stage 3B verification.*

### Diagram 4 — Clinical Intake & Assessment State Machine

```mermaid
stateDiagram-v2
  [*] --> Intake_Demographics : "Step 1: Pseudonymous ID, Age, BMI, Dominance"
  Intake_Demographics --> Intake_History : "Step 2: Medical & Mobility History"
  Intake_History --> Confounders_Consent : "Steps 3–4: Aids, Pain/Fatigue & Consent"
  Confounders_Consent --> Camera_Setup : "TUG Markers >= 30% Span & Supervision"
  Camera_Setup --> Recording : "Go Cue & Physical Stopwatch"
  Recording --> Quality_Gate : "Upload / Video Container & Pose Probe"
  Quality_Gate --> LowReliability_Rerecord : "Missing Landmarks / Camera Move / Low Light (rejected)"
  Quality_Gate --> AnalysisReady_Report : "6-Phase TUG Complete (complete)"
  LowReliability_Rerecord --> Camera_Setup : "Adjust Framing or Save Manual Observation"
  AnalysisReady_Report --> Clinician_Signed : "PATCH /visits/{id} (reviewed=true, notes)"
```

*State lifecycle linking four-step participant intake, camera calibration, quality gating, and clinician-verified reporting under research-only limits.*

### Diagram 5 — Database Entity-Relationship Schema (`supabase/migrations/001–005`)

```mermaid
erDiagram
  AUTH_USERS ||--o| CLINICIANS : "approved as"
  AUTH_USERS ||--o{ PATIENTS : "owns"
  AUTH_USERS ||--o{ AUDIT_LOGS : "records"
  AUTH_USERS ||--o{ ASSESSMENT_JOBS : "owns"
  AUTH_USERS ||--o{ WORKSPACE_ROLES : "configures"
  AUTH_USERS ||--o{ CAMERA_LINKS : "pairs phone"
  WORKSPACE_ROLES ||--o{ MOVEMENT_LOGS : "tracks (owner, role)"
  MOVEMENT_LOGS ||--o{ REPORT_GRANTS : "shares (owner, report)"
  CLINICIANS ||--o{ REPORT_GRANTS : "receives"
  PATIENTS ||--o{ ASSESSMENTS : "has (owner, patient)"
  PATIENTS ||--o{ CONSENT_RECORDS : "scoped to (owner, patient)"
  ASSESSMENTS ||--o{ CONSENT_RECORDS : "attested by"
  ASSESSMENTS ||--|| ASSESSMENT_JOBS : "executed by"

  CLINICIANS {
    uuid user_id PK
    text role
  }
  PATIENTS {
    uuid id PK
    uuid owner FK
    text label
    jsonb profile
  }
  ASSESSMENTS {
    uuid id PK
    uuid owner FK
    uuid patient FK
    text status
    boolean reviewed
    text diagnosis
    date follow_up
    uuid guided_key
  }
  ASSESSMENT_JOBS {
    uuid id PK
    uuid assessment_id UK
    text status
    integer attempts
    text lease_owner
  }
```

*Summary relational model enforcing `(owner, patient)` composite foreign keys, restrictive clinician RLS policies, and private `recordings` storage isolation ([full ERD with all columns](docs/architecture/database-erd.md)).*

### Diagram 6 — Quality Gate, CI/CD & Production Release Workflow

```mermaid
flowchart LR
  Dev["Local Checks (ruff, pytest, supabase, eslint, tsc, build, validate-docs)"] -->|"git push"| CI["GitHub Actions (.github/workflows/ci.yml)"]
  CI -->|"Backend 56 tests + EGL Libs"| CIPass{"All 4 CI Jobs Pass?"}
  CIPass -->|No| Fix["Fix Regression on Feature/Main"]
  CIPass -->|Yes| VercelPrev["Vercel Build (web + backend Services)"]
  VercelPrev --> Smoke["Production Smoke Checks (HTTP Headers, Axe, Auth Gates)"]
  Smoke --> Live["https://strideguard-gewx.vercel.app"]
```

*Automated local, GitHub Actions CI, and Vercel Services deployment verification pipeline.*

---

## Camera Setup, Calibration & Recording Settings

For full spatial diagrams, lens rules, and troubleshooting steps, read [docs/camera-capture-guide.md](docs/camera-capture-guide.md).

| Parameter | Baseline Specification | Rationale |
|---|---|---|
| **Walkway** | **~5 m (15 ft)** flat, non-slip corridor (`1 m` start buffer + `3 m` active zone + `1 m` end buffer) | Discards the **first 2 accelerating strides** and **last decelerating stride** |
| **Tripod & Framing** | Bubble-leveled tripod at **ASIS / pelvic height** (`~85–100 cm`), landscape `16:9` with gridlines | Minimizes vertical parallax while fitting crown-to-toes inside 80% safe zone |
| **Views** | **Lateral (sagittal)** at `3–4 m` perpendicular + **Frontal (coronal)** on centerline | Lateral tracks knee/stoop/stance %; frontal captures shoulder roll & pelvic obliquity |
| **Smartphone (Portable)** | **`120 fps`+ slow-motion at `720p HD`** (or `60 fps` at `1080p` in dim rooms); AE/AF locked | Eliminates foot-blur without requiring desktop optics; disable ultrawide & stabilization crop |
| **DSLR / Manual Cam** | `30` or `60 fps` CFR, **shutter `>= 1/250 s`** (`>= 1/500 s` for fast gait/fall drills) | Crisp heel-strike/toe-off timing and zero VFR velocity distortion |
| **Webcam / Live Kiosk** | `>= 30 fps` (`60 fps` preferred) at `720p/1080p`, matte backdrop, `>= 35` mean luminance | Rigid mount at pelvis-to-chest height; anti-flicker matched to `50/60 Hz` LEDs |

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

## Quick Start (Local Loopback Demo)

1. **Fetch verified runtime pose weights** (`pose_landmarker_full.task`):
   ```sh
   sh scripts/assets.sh
   ```
2. **Backend (Python `3.11+` virtual environment):**
   ```sh
   python3.11 -m venv .venv
   .venv/bin/pip install -r backend/requirements-dev.txt
   STRIDEGUARD_ENV=development STRIDEGUARD_DEMO_MODE=true .venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000
   ```
3. **Frontend (Node `24+`):**
   ```sh
   npm ci --prefix web
   npm run assets --prefix web
   NEXT_PUBLIC_DEMO_MODE=true NEXT_PUBLIC_API=http://127.0.0.1:8000 npm run dev --prefix web
   ```
4. Open [http://localhost:3000](http://localhost:3000) for public educational guides or [http://localhost:3000/workspace](http://localhost:3000/workspace) for the loopback demo (`STRIDEGUARD_DEMO_MODE=true` is restricted to loopback hosts; hosted deployments fail closed).

### Environment Variables (`.env.example`)
Copy `.env.example` to `.env` (and `NEXT_PUBLIC_*` entries to `web/.env.local` for standalone Next dev). Never commit `.env*` files. Full configuration and Vercel Services binding documentation live in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## API Endpoints Reference

Core FastAPI endpoints exposed via [backend/main.py](backend/main.py) (proxied under `/api/*` by [web/src/app/api/[...path]/route.ts](web/src/app/api/%5B...path%5D/route.ts); full contracts in [docs/API.md](docs/API.md)):

| Method & Path | Auth | Summary |
|---|---|---|
| `GET /health`, `GET /ready` | Public | Liveness and backing store / MediaPipe asset readiness probes (`200` / `503`) |
| `GET`, `POST /patients`, `DELETE /patients/{patient}` | `auth` | Owner-scoped patient records and cascade deletion (`409` if queued/active) |
| `POST /patients/{patient}/upload-url` | `auth` | Generates direct-to-Supabase Storage signed upload ticket (`<= 100 MiB`) |
| `POST /patients/{patient}/visits/from-storage` | `auth` | Probes pending storage upload, promotes `{owner}/{visit_id}`, queues job (`202`) |
| `POST /patients/{patient}/visits` | `auth` | Streams multipart upload (`256 KiB` chunks <= `100 MiB`), probes PyAV container (`202`) |
| `POST /visits/{id}/process` | `auth` | Idempotently claims DB job lease & executes inference synchronously on serverless |
| `GET /visits`, `GET /visits/{id}` | `auth` | Paginated history, orthogonal interpretation, and signed `playback_token` |
| `GET /visits/{id}/video` | `auth` / token | HTTP `206` byte-range streaming (`2 MiB` chunk cap under `VERCEL=1`) |
| `PATCH /visits/{id}`, `/cancel`, `/withdraw-consent`, `DELETE /visits/{id}` | `auth` | Clinician review sign-off, job cancellation, consent purge, and audit logging |
| `POST /coach` | `auth` (local) | Bounded loopback Ollama / deterministic Q&A router (`404` when hosted) |

---

## Evaluation Status & Known Limitations

- **Clinical TUG & Live Heuristics ([docs/measurements.md](docs/measurements.md)):** Monocular projected 2D angles depend on camera perpendicularity; independent physical stopwatch verification and clinician review remain mandatory.
- **Experimental Exercise / Optical Mocap Models ([docs/OPTIMIZATION-REPORT.md](docs/OPTIMIZATION-REPORT.md), [docs/research-report.md](docs/research-report.md), [docs/retune.md](docs/retune.md)):** Remain **RESEARCH ONLY (release blocked)** — webcam squat MLP scored `70.3%` F1 (`253` FPs on held-out frames), and 3D optical Extra Trees scored `84.43%` internal (`UI-PRMD`) / `85.80%` external (`Zenodo`, `2,252` FN) with `0.0725` single-frame external F1.
- **Experimental Presence & Biomechanics ([docs/presence-pipeline.md](docs/presence-pipeline.md)):** Validated across 8 synthetic canonical trajectories (`1.0` synthetic AUROC, `4.009 ms` CPU mean latency over 135 frames, `0` false acute-threat escalations on postural/gait hard negatives). Empirical multi-site video evaluation across licensed external datasets remains pending.

---

## Verification & Subdirectory Index

Run full verification checks locally:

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

| Directory | Documentation | Scope |
|---|---|---|
| `web/` | [web/README.md](web/README.md) | Next.js App Router frontend, SEO assets, same-origin API proxy, Playwright/E2E suite |
| `backend/` | [backend/README.md](backend/README.md) | FastAPI API, signed uploads, serverless job runner, PyAV/MediaPipe pose & ML presence |
| `supabase/` | [supabase/README.md](supabase/README.md) | Ordered SQL migrations `001`–`005`, RLS isolation, embedded `PGlite` tests |
| `scripts/` | [scripts/README.md](scripts/README.md) | Asset fetcher, research runner, markdown link & Mermaid validator |
| `docs/` | [docs/README.md](docs/README.md) | Architecture diagrams, [SEO specification](docs/SEO.md), [Camera Capture Guide](docs/camera-capture-guide.md), audits |

- **Contributing & Security:** [CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md) · [docs/RELEASE.md](docs/RELEASE.md)
- **License:** No root `LICENSE` file is committed (`web/package.json` is `"private": true`, `"UNLICENSED"`). Upstream datasets preserve respective source licenses in [docs/dataset-sources.md](docs/dataset-sources.md).
