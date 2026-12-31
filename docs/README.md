# StrideGuard Documentation Index

Central documentation directory for architecture, security, privacy, clinical boundaries, verification results, SEO, and historical ML research records.

## Production readiness

[Issue register](AUDIT.md) · [Optimizations](OPTIMIZATION-REPORT.md) · [Offline experiments](ML-EVALUATION.md) · [Measurements](PERFORMANCE-BENCHMARKS.md) · [Optional features](FEATURE-IMPLEMENTATION.md) · [Test results](TEST-RESULTS.md)

## Mobile Camera, WebRTC & Validation Deliverables

| Document | Description |
|---|---|
| [MOBILE-TESTING.md](MOBILE-TESTING.md) | Simulated Android/iOS browser viewport profiles, 30-flip & 20-rotation tests, 4G/3G throttling, and hardware gaps |
| [CAMERA-VALIDATION.md](CAMERA-VALIDATION.md) | Camera error taxonomy, lifecycle interruption recovery, calibration wizard checks, and acceptance targets |
| [BACKEND-CAMERA-TESTING.md](BACKEND-CAMERA-TESTING.md) | FFmpeg MP4/MOV/WebM H.264/HEVC/VP8/VP9 containers, VFR/rotation verification, temp cleanup, and pairing API checks |
| [MEDIAPIPE-BENCHMARKS.md](MEDIAPIPE-BENCHMARKS.md) | Pose Landmarker Lite, Full, and Heavy Chromium CPU benchmarks, adaptive profiles, and endurance telemetry |
| [WEBRTC-TESTING.md](WEBRTC-TESTING.md) | Cross-device QR/companion 20-cycle pairing endurance, `getStats()` metrics, and physical NAT/TURN limits |
| [DEVICE-COMPATIBILITY.md](DEVICE-COMPATIBILITY.md) | Chromium (`99/99`), WebKit (`99/99`), Firefox (`BLOCKED` rev 1589), accessibility, zoom, and physical target status |
| [PWA-VALIDATION.md](PWA-VALIDATION.md) | Manifest icons, network-only service worker, offline `503` shell, zero Cache Storage verification, and LHCI metrics |
| [CAMERA-BUG-REGISTER.md](CAMERA-BUG-REGISTER.md) | Camera/WebRTC/PWA defect tracker (`CAM-01`–`CAM-07`) with root causes, fixes, and retest states |
| [QA-REPORT.md](QA-REPORT.md) | Overall QA audit summary linking [REGRESSION-REPORT.md](REGRESSION-REPORT.md), [PERFORMANCE-REPORT.md](PERFORMANCE-REPORT.md), [ACCESSIBILITY-REPORT.md](ACCESSIBILITY-REPORT.md), [AI-VALIDATION.md](AI-VALIDATION.md), [CAMERA-TESTING.md](CAMERA-TESTING.md), and [BUG-REGISTER.md](BUG-REGISTER.md) |

## Architecture & Engineering Guides

| Document | Description |
|---|---|
| [AUDIT.md](AUDIT.md) | Complete repository audit ledger (`SG-001`–`SG-021`), root causes, fixes, and resolution status |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System overview, component boundaries, durable processing trade-offs, and index of 15 Mermaid diagrams |
| [architecture/](architecture/) | Individual verified Mermaid diagrams (`system-context.md` through `error-recovery.md`) |
| [API.md](API.md) | FastAPI endpoints, streaming uploads, HTTP Range playback tokens, cancellation, and error schemas |
| [DATABASE.md](DATABASE.md) | Supabase/Postgres tables, RLS policies, composite FK isolation, private bucket, PGlite checks |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Environment variables, `compose.yaml` non-root containers, TLS proxy limits, startup recovery, rollback |
| [operations.md](operations.md) | Service boundaries, explicit demo gates, clinician verification, job manager, and release checklist |
| [workbench.md](workbench.md) | Clinician UI & live camera workflows, controls, retry handling, and keyboard shortcuts |
| [measurements.md](measurements.md) | TUG phases, PyAV rotation/luminance guards, live heuristics, CDC chair stand bands, and safety rules |
| [camera-capture-guide.md](camera-capture-guide.md) | 5 m walkway protocol, ASIS tripod leveling, dual-view angles, FPS/shutter matrix, and troubleshooting |

## Security, Privacy & Clinical Safety

| Document | Description |
|---|---|
| [CLINICAL-LIMITATIONS.md](CLINICAL-LIMITATIONS.md) | Explicit intended use, non-diagnostic guarantees, and measurement failure boundaries |
| [SECURITY.md](SECURITY.md) | Threat model, fail-closed auth, BOLA controls, CSP headers, upload validation, AI injection defenses |
| [PRIVACY.md](PRIVACY.md) | On-device vs stored boundaries, consent records/withdrawal, PHI-scrubbed audits, deletion |
| [Security Policy (root)](../SECURITY.md) | Vulnerability reporting instructions and supported scope |

## Testing, Performance & SEO

| Document | Description |
|---|---|
| [TESTING.md](TESTING.md) | Unified frontend, backend, database, Playwright, and documentation test runner guide & outcomes |
| [verification.md](verification.md) | Reproducible command verification ledger (including preserved Dec 2026 baseline & updated checks) |
| [PERFORMANCE.md](PERFORMANCE.md) | Bundle code-splitting, inline SVG preview charts, and before/after Playwright lab timings |
| [SEO.md](SEO.md) | Metadata matrix, canonical origin policy, Schema.org JSON-LD, and indexing boundaries |
| [SEO-AUDIT.md](SEO-AUDIT.md) | SEO audit findings and fixes (`/testing` sitemap, JSON-LD, `not-found`, `/robot.txt` removal) |
| [CONTENT-STRATEGY.md](CONTENT-STRATEGY.md) | Scientific copy standards, internal linking, and public guide structure |
| [AI-DISCOVERABILITY.md](AI-DISCOVERABILITY.md) | `/llms.txt` scope, public guide enumeration, and excluded private boundaries |

## Preserved Machine Learning Research Records

| Document | Description |
|---|---|
| [model-card.md](model-card.md) | StrideGuard v2 96-frame webcam squat MLP architecture and inference rules |
| [dataset-card.md](dataset-card.md) | Legacy CSV dataset provenance, split gaps, and licensing notes |
| [OPTIMIZATION-REPORT.md](OPTIMIZATION-REPORT.md) | Experiment log preserving failed v2 release criteria (`70.3%` test F1; kept research-only) |
| [baseline-comparison.md](baseline-comparison.md) | Exploration comparing v1 and v2 on identical held-out source rows |
| [exercise-model.md](exercise-model.md) | Reproducing webcam research training/parity checks and UI visual references |
| [research-report.md](research-report.md) | Separate 3D optical motion capture Extra Trees & neural benchmark evaluation (release blocked) |
| [dataset-audit.md](dataset-audit.md) | Optical motion capture frame/subject audit across UI-PRMD and Zenodo TRC recordings |
| [dataset-sources.md](dataset-sources.md) | Dataset source screening register and licensing boundaries |
| [presence-pipeline.md](presence-pipeline.md) | Isolated orthogonal camera presence, posture, gait, and safety pipeline spec |
| [retune.md](retune.md) | Multi-seed Conv3D/MLP tuning study showing unmet generalization gates |

## Planning & Governance

| Document | Description |
|---|---|
| [CHANGELOG.md](CHANGELOG.md) | Detailed log of upgrade changes on `upgrade/strideguard-comprehensive-audit` |
| [ROADMAP.md](ROADMAP.md) | Completed hardening foundations, engineering roadmap, and clinical validation gates |
| [Contributing Guide](../CONTRIBUTING.md) | Branching, pre-PR verification commands, synthetic fixture policy |
