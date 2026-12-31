# Regression ledger · 31 December 2026

## Execution

Used the existing qa/end-to-end working branch at c425a66, including uncommitted QA changes. No production data writes, merge, push or deployment. Local servers used fictional identities and temporary storage. Browser tests ran on macOS arm64 with Node 24.13.0, Next 16.5.3 and Python 3.11.

| Check | Outcome |
| --- | --- |
| npm ci, lint, typecheck, test, build in web | Passed. Clean install and production builds used a disposable copy with sibling docs available for predictor fixtures. |
| npm run test:e2e and npm run test:a11y | Passed. Repeated on the isolated final server with only loopback addresses adjusted in the temporary test copy. |
| python -m pytest -q | 61 passed and one optional LangGraph import skipped in the base environment. All 62 passed with the local optional package directory on PYTHONPATH. |
| Ruff and node supabase/tests/check.mjs | Passed. PGlite exercised migrations and database access boundaries. |
| Chrome DevTools, React Profiler, Lighthouse CI | See [performance](PERFORMANCE-REPORT.md). |
| GitHub Actions | Browser job added to CI. Hosted execution pending. |

## Counting rules

Count each pytest case, named script, movement trace, browser viewport, zoom combination and camera restart once. Repeated runs, individual assertions, screenshots, performance observations inside a run and duplicate access scripts are excluded. The camera and network suites are broken down by scenario. The public smoke check and the final Lighthouse gate each count once.

| Group | Cases | Detail |
| --- | ---: | --- |
| Backend | 62 | Includes the concurrent store test |
| Database | 1 | PGlite harness |
| Node | 6 | engine, network, optical, camera-start, pose-cases, vercel-proxy |
| Movement | 64 | 63 expected results and one confound |
| Viewport | 198 | Two engines × nine routes × eleven sizes |
| Zoom | 10 | Five routes × two zoom factors |
| Core browser scripts | 8 | hydration, access, landing-review, workflow-contrast, scroll-stack, motion, preferences, preview |
| Additional browser scripts | 18 | reset-session, private-pages, route-audit, registration, clinician-access, profile, dashboard, patients, report-directory, movement-summary, assessment-entry, deferred-media, mobility, paired-session, google-login, api-recovery, axe-journeys, workspace-live |
| Synthetic build | 4 | live-report, guided-clinical, guided, studio |
| Camera | 52 | 50 restart cycles, baseline soak and revised one-minute run |
| Network | 2 | 4G and throttled 3G, each including offline recovery |
| Public homepage | 1 | Chromium navigation and title |
| Lighthouse | 1 | Final CI assertions |
| Total executed | 427 | Firefox's 99 unstarted combinations are separate |

## Reproduction

From a fresh checkout follow the [guided setup](guided/README.md). The browser job in .github/workflows/ci.yml supplies the full local commands. Use the lockfile, install Playwright browsers, stage the verified model and WASM files, then build with fictional auth settings. Keep the conventional localhost web server on 3000 and disposable API on 8108. For the synthetic build start a second disposable API on 8119 with WEB_ORIGIN set to http://127.0.0.1:3119. Never use a shared database.

Run the following from web after starting the local services. Use a separate output directory for each build. A concurrent rebuild interfered with an earlier profile scan and two workspace journeys. All three passed on the dedicated final server.

```sh
node tests/pose-cases.mjs
node tests/movement-ground-truth.mjs
node tests/google-login.mjs
node tests/api-recovery.mjs
node tests/axe-journeys.mjs
node tests/browser-zoom.mjs
node tests/synthetic-demo.mjs
node tests/network-profile.mjs
CYCLES=50 SECONDS_PER_RUN=0.5 COLLECT_GC=1 node tests/camera-endurance.mjs
SECONDS_PER_RUN=1800 node tests/camera-endurance.mjs
QA_SCREENSHOTS=/tmp/sg-current node tests/viewport-matrix.mjs
```

Set QA_BASELINE to a separate trusted screenshot directory to compare exact PNG bytes with the same browser, fonts and machine. ENGINE selects chromium, webkit or firefox. The test fails on a mismatch. Images, pairing details and PDF exports stay outside the repository. The synthetic build aliases the pose module only in a temporary directory and removes the build and fictional PDF when finished.
