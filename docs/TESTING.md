# Testing & Quality Assurance

## Purpose and Scope

Documents every unit, integration, database isolation, end-to-end Playwright, accessibility, and documentation test suite in StrideGuard, reproducible commands, synthetic data policies, and latest observed results.

## Test Suites & Commands

| Layer | Command | Coverage & Scope |
|---|---|---|
| Backend Lint | `.venv/bin/ruff check backend` | Static lint rules (`E4`, `E7`, `E9`, `F`, `I`, `UP`) configured in `pyproject.toml`. |
| Backend Tests | `.venv/bin/pytest -v` | API auth/fail-closed boundaries, streaming uploads/Range video, durable `JobManager` recovery/retries/cancellation, PyAV rotation/dark-frame guards, TUG phases, coach prompt injection, optical/webcam parity (`34 tests`). |
| Database SQL / RLS | `node supabase/tests/check.mjs` | Embedded PGlite runs `001`–`003` migrations and verifies cross-owner FK blocking, `anon` denial, `authenticated` owner isolation & write denial, private `recordings` bucket config, and cascade deletes (`7 checks`). |
| Frontend Lint & Types | `npm run lint --prefix web && npm run typecheck --prefix web` | ESLint (`eslint src`) and TypeScript strict check (`tsc --noEmit`). |
| Frontend Unit Tests | `npm run test:unit --prefix web` | `tests/engine.mjs` (action heuristics, CDC age/sex bands, interruptions), `tests/network.mjs` (98 v2 MLP parity probes), `tests/optical.mjs` (330-feature ONNX export). |
| Production Web Build | `npm run build --prefix web` | Fail-closed Next.js 16 webpack build (`24` static/SSG/dynamic targets). |
| Post-Audit Browser Check | `BASE_URL=http://localhost:3100 node .../post_audit.mjs` | Cold + warm timings, desktop (`1440px`) & mobile (`375px`) screenshots, `320–1920px` overflow sweep, `axe-core` WCAG 2.0/2.1/2.2 A/AA checks (`light`, `dark`, `light-contrast`, `mobile375`), print CSS, SEO/headers. |
| E2E Regression Suite | `BASE_URL=http://localhost:3100 API_URL=http://127.0.0.1:8100 node web/tests/upgrade-regression.mjs` | Live `Session report` route & stream retention, Capture path/cue guards, `415` media probe, cancellation & `failed`/`cancelled` review suppression, dark pre-paint reload hydration, `prefers-reduced-motion` pause, SEO canonicals/`404`. |
| Documentation & Diagrams | `node scripts/validate-docs.mjs` | Validates every relative markdown link, code/Mermaid fence closure, Mermaid diagram headers, HTML-tag hygiene, and balanced quotes across root & `docs/`. |

## Existing Playwright Workspace Suites (`web/tests/`)

Additional browser scripts under `web/tests/` target the standard local dev/demo ports (`localhost:3000` / `8000`) with virtual camera fixtures (`data/motion.y4m`, `data/pose.y4m`, `data/pose_squats.mp4`): `access.mjs`, `hydration.mjs`, `landing-review.mjs`, `workflow-contrast.mjs`, `scroll-stack.mjs`, `motion.mjs`, `evidence.mjs`, `preferences.mjs`, `studio.mjs`, `guided.mjs`, `live.mjs`, `workflow.mjs`, `timed.mjs`, `research.mjs`, `mocap.mjs`, `workspace-live.mjs`, and `knee-grid.mjs`.

## Test Media & Synthetic Data Policy

- All automated tests use synthetic arrays, programmatically built minimal MP4 bytes, or openly licensed public pose fixtures (`data/pose_squats.mp4`). Real patient recordings must **never** be committed or used in automated test runs.
- Baseline Python tests previously omitted `pythonpath` in `pytest.ini` (resolved by adding `pythonpath = ["."]` and `testpaths = ["backend/tests"]` in `pyproject.toml`).

## Latest Observed Results Summary

- Backend: `34 passed` (`pytest -v`), `0` Ruff errors.
- Database (`PGlite`): `database checks passed` (`7/7` security/isolation checks).
- Frontend unit: `engine.mjs`, `network.mjs`, `optical.mjs` passed (`5` suites/assertions groups cleanly).
- Regression E2E (`upgrade-regression.mjs`): `6/6` regression scenarios passed.
- Playwright visual/a11y sweep (`post_audit.mjs`): `0` console/page/HTTP errors across all routes, `0` horizontal overflow at all `9` breakpoints (`320–1920 px`), and `0` `axe-core` violations across `light`, `dark`, `light-contrast`, and `mobile375`.
- ML Benchmark gate (`node web/tests/benchmark.mjs --gate`): **Intentionally fails** due to preserved unmet precision/recall/F1 release targets (`docs/OPTIMIZATION-REPORT.md`, `docs/research-report.md`). Never bypass or mute this gate.

## Related Documentation

- [Verification Ledger](verification.md)
- [Performance Report](PERFORMANCE.md)
- [CI/CD Workflow Diagram](architecture/ci-cd-workflow.md)
