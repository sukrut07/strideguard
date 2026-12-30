# StrideGuard Scripts (`scripts/`)

Operational utility scripts for fetching checksum-verified runtime models, reproducing offline ML studies, and validating markdown documentation integrity.

| Script | Usage | Purpose |
|---|---|---|
| [assets.sh](assets.sh) | `sh scripts/assets.sh` (or `sh scripts/assets.sh research`) | Downloads and SHA-256 verifies `data/pose.task` (`pose_landmarker_full.task`), plus optional research comparison test clips & references when `research` is passed |
| [research.sh](research.sh) | `./scripts/research.sh --profile [quick\|standard\|research]` | Runs offline optical motion capture experiments (`backend.ml.lab` / `backend.ml.retune`), logging outputs under `data/lab/logs` |
| [train-exercise.sh](train-exercise.sh) | `sh scripts/train-exercise.sh` | Reproduces standalone webcam v2 exercise classification training benchmarks |
| [validate-docs.mjs](validate-docs.mjs) | `node scripts/validate-docs.mjs` | Validates all repository markdown files for conflict markers, broken relative links, balanced Mermaid quotes, HTML tags inside Mermaid diagrams, and supported diagram headers |
