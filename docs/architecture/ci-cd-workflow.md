# Diagram 13 — CI/CD Verification Workflow

**Scope:** Automated quality, security, database isolation, build, and documentation verification gates configured in `.github/workflows/ci.yml` and `.github/workflows/research-model.yml`.

```mermaid
flowchart LR
  Trigger["Pull Request / Push to main"] --> Parallel
  subgraph Parallel["Application CI (.github/workflows/ci.yml)"]
    BE["Backend: ruff check + pytest (34 tests)"]
    DB["Database: PGlite migrations + verify.sql isolation checks"]
    FE["Frontend: eslint + tsc --noEmit + unit tests + next build"]
    Docs["Docs: relative link integrity + Mermaid diagram validation"]
  end
  Trigger --> Parity["Research CI (.github/workflows/research-model.yml): node web/tests/network.mjs"]
  Manual["workflow_dispatch"] --> Gate["Promotion Gate: train-exercise.sh + test_exercise.py + benchmark.mjs --gate"]
```
