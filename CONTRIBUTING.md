# Contributing to StrideGuard

Thank you for contributing to StrideGuard. StrideGuard is a clinician-facing mobility research platform; contributions must preserve clinical safety boundaries, experimental ML isolation, and owner-scoped data privacy.

## Scope & Principles

1. **Clinical safety first:** Never present 2D pose estimates, heuristic repetition counts, or automated TUG timings as clinical diagnoses or independent fall-risk determinations. Keep CDC/STEADI review gates (`reviewed = true`, verified clinician status, independent stopwatch verification) intact.
2. **Research isolation:** Keep experimental ML pipelines (`backend/ml/`, `docs/mocap/`, `web/src/components/pose/exercise.json`) strictly decoupled from patient assessment scoring and clinical reports.
3. **Never alter historical benchmarks or invent metrics:** Do not mutate archived evaluation files (`docs/evaluation.json`, `docs/mocap/evaluation.json`, `docs/training.json`) to improve reported metrics.

## Development Workflow

1. Create a feature or fix branch from `main` (never commit directly to `main`, and never commit secrets or patient media):
   ```sh
   git switch -c feat/short-description
   ```
2. Install dependencies:
   - Python: `.venv/bin/python` with `requirements` and development dependencies (`pytest`, `ruff`)
   - Node.js 24+: `npm ci --prefix web && npm ci --prefix supabase/tests`
3. Run quality checks before opening a pull request:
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
4. For UI or visual changes, capture and verify desktop (`1440px`) and mobile (`375px`) screenshots, light/dark/high-contrast themes, keyboard focus order, and reduced-motion behavior.
5. Update relevant Markdown documentation in `docs/` and Mermaid architecture diagrams in `docs/architecture/` whenever API routes, database schema, or workflows change.

## Pull Request Expectations

- Include reproducible unit/integration tests for bug fixes or security hardening.
- Use synthetic or explicitly licensed public fixtures (`data/pose_squats.mp4`, `data/motion.y4m`) for automated tests — **never commit or test with identifiable patient video**.
- Keep pull requests focused and reference affected files clearly.

For guided sessions, follow [the contributor map](AGENTS.md) and run the [workspace verification suite](docs/guided/README.md#verification). State which checks used mocked identities, prerecorded footage or physical devices.
