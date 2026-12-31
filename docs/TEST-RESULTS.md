# Local verification · 31 December 2026

Ran from the merged main baseline on macOS with Python 3.11, Node 24.13 and Playwright Chromium. Used synthetic accounts and camera input, intercepted authentication and a temporary loopback backend. Existing fixture-based Python checks and the licensed offline optical comparison are separate from simulated browser sessions. No deployment, hosted writes or production database access.

|Command or group|Observed outcome|
|---|---|
|npm ci in web|Passed. Zero npm audit findings at install time. npm reported an ESLint 9 support warning.|
|npm run lint, npm run typecheck, npm test, npm run build in web|Passed with optional camera and research flags enabled and again with default flags. Production build generated 35 static pages.|
|npm run test:e2e|Passed on the feature build after fixing a mobile test that tried to play unloaded media. Covers hydration with and without extension simulation, landing interactions, scroll, WebGL and fallback, preferences, preview and contrast.|
|npm run test:a11y|Passed. Axe tags include wcag2a, wcag2aa, wcag21aa and wcag22aa. Both themes on home, documentation, live redirect and workspace. Checked overflow at 320, 375, 390, 768, 1024, 1280, 1440 and 1920 px.|
|node tests/route-audit.mjs in web|Passed on 26 paths at 320 and 1920 px with 25 distinct same-origin link paths and simulated session expiration. Excludes external links.|
|python -m pytest -q|61 passed with optional graph dependencies. Includes denied summary requests, unexpected fields, evidence tampering, endpoint policy inventory, consent, owner isolation, timing and upload cleanup.|
|node supabase/tests/check.mjs|PGlite checks passed locally.|
|Web engine and parity|Existing action, interruption, bilateral and quality cases passed. Existing exported network matched 98 Python probes. Optical scaler, invalid features and ONNX checks passed. Candidate networks were never exported.|
|Additional browser and proxy scripts|Passed vercel-proxy, google-login, registration, clinician-access, profile, dashboard, patients, report-directory, movement-summary, assessment-entry, deferred-media, mobility and paired-session. Pairing rerun also verified aggregate-only research POST and the returned evidence.|
|Camera regressions|Passed startup timeout, permission denial, late permission cleanup, disconnect, cancellation, ring wrap and resolution changes. In Chromium, simulated denial followed by retry, a delayed model request, loading state, Quality panel, Kalman selection, export fields and track termination passed.|
|Offline experiments|Ran backend.ml.temporal and piped backend.ml.filter_study into node web/tests/filter-study.mjs --study. See [results](ML-EVALUATION.md).|

## Reproduce optional checks

Follow [the guided setup](guided/README.md) and [feature settings](FEATURE-IMPLEMENTATION.md). Use a fresh development-only data directory. Install the optional graph dependencies for the research tests. In web, build with all four public flags enabled, then run the production server on localhost port 3000 and the restricted demo API on loopback port 8108.

~~~sh
npm run test:e2e
npm run test:a11y
node tests/route-audit.mjs
TEST_CAMERA_LAB=true TEST_CAMERA_RECOVERY=true node tests/camera-performance.mjs
TEST_CAMERA_LAB=true CAMERA_SECONDS=30 node tests/camera-performance.mjs
TEST_RESEARCH_SUMMARY=true node tests/paired-session.mjs
~~~

## Outstanding checks

No field INP, physical phone relay, hardware GPU comparison, screen-reader certification, hosted signup and token lifecycle, real recording suspension, or device matrix. The simulated delay covers the model path only. Standalone scripts requiring a prerecorded person, specialized demo services, real external providers or historical research release gates were outside the synthetic browser run. Clinical suitability and full WCAG 2.2 AA conformance remain unverified. The local video stack emits duplicate native class warnings on macOS. See the [issue register](AUDIT.md).
