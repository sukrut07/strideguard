# StrideGuard Backend (`backend/`)

Python `3.11+` FastAPI ASGI service powering fail-closed Supabase JWT/clinician gating, streaming & signed direct video ingestion, durable PostgreSQL job leases, MediaPipe/PyAV Timed Up and Go analysis, and an isolated ML biomechanics research lab.

> **Clinical Isolation Boundary:** Keep `backend/ml/` research pipelines isolated from `backend/biomechanics/tug.py`, `backend/mobility.py`, and clinical `/visits` scoring per [AGENTS.md](../AGENTS.md).

## Layout

- [main.py](main.py) — FastAPI endpoints (`/health`, `/ready`, `/patients/*`, `/visits/*`, `/audit`, local `/coach`), request-ID logging, `2 MiB` range chunking under `VERCEL=1`, security headers.
- [store.py](store.py) — Supabase Postgres/Storage (`recordings` bucket) + loopback local store, signed pending upload promotion (`create_signed_upload`, `promote_pending_video`), audit logging, and durable job queues.
- [jobs.py](jobs.py) — `JobManager` (`ThreadPoolExecutor` dispatcher locally; `process_assessment()` synchronous claim for `POST /visits/{id}/process` in serverless deployments).
- [vision/pose.py](vision/pose.py) — PyAV container decode, display-matrix rotation normalization, luminance (`>= 35`), and lazy `PoseLandmarker` initialization via `ExitStack`.
- [biomechanics/tug.py](biomechanics/tug.py) — 6-phase TUG segmentation, timestamp monotonicity checks, and step heuristics.
- [mobility.py](mobility.py) & [guided.py](guided.py) — Patient profile validation, protocol rules, CDC age/sex bands, multi-role workspace handlers.
- [ml/presence/](ml/presence/__init__.py) — Isolated 5-axis research module (`schema.json`, `keypoints.py` COCO/Halpe/NTU/SMPL/MP-33 harmonizer & FPS resampler, `biomechanics.py` vectorized feature extractor, `evaluate.py` temperature calibration & anti-bias subgroup matrix).
- [tests/](tests/) — 56 `pytest` unit, security, API, serverless upload, TUG, and presence biomechanics tests.

## Deployment Size & Dependency Split

- Production/Vercel dependencies live in [pyproject.toml](pyproject.toml) (`av`, `fastapi`, `httpx`, `mediapipe`, `numpy`, `opencv-python-headless`, `python-multipart`, `supabase`, `uvicorn`). Heavy ML packages (`torch`, `xgboost`, `scikit-learn`) stay isolated in `ml/research.txt` and excluded by [.vercelignore](.vercelignore) so serverless bundles remain compact (`< 500 MB`).
- Install local dev/CI test tools with `.venv/bin/pip install -r backend/requirements-dev.txt`.

## Verification

```sh
sh scripts/assets.sh               # Required for full pose inference tests
.venv/bin/ruff check backend
.venv/bin/pytest -v
```

See [docs/API.md](../docs/API.md) and [docs/presence-pipeline.md](../docs/presence-pipeline.md).
