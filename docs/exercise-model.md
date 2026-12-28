# Squat pattern research

Open Live Detection → Movement → Research preview outside a timed trial. Begin standing in full view. After 96 consecutive usable observations the preview can show a bilateral match. A cycle is experimental. Neither output enters clinical scoring, patient records, timed counters or reports.

## Reproduce locally

Use Python 3.11 and Node 24 after the [repository setup](../README.md). Review [data use](dataset-card.md) first. Downloads stay under ignored data/training. The training command overwrites the research export and generated reports. Use a clean branch. No remote training service is involved.

```sh
uv pip install scikit-learn==1.9.1
# If inputs are absent, download and train with sh scripts/train-exercise.sh
OMP_NUM_THREADS=2 .venv/bin/python -m backend.ml.exercise
.venv/bin/python -m pytest -q
node web/tests/network.mjs
node web/tests/benchmark.mjs --save
node web/tests/benchmark.mjs --json
npm run lint --prefix web
npm run build --prefix web
npm run start --prefix web -- -H 127.0.0.1
# In another terminal with Playwright Chromium and data/pose.y4m
(cd web && BASE_URL=http://127.0.0.1:3000 node tests/research.mjs)
```

Run `node web/tests/benchmark.mjs --gate` for a nonzero status on failed engineering targets. The manual GitHub workflow retrains and runs that check. It has no deployment step. Pull requests run saved parity probes. Protect releases separately.

Recreate v1 with `.venv/bin/python -m backend.ml.baseline`. This writes only the baseline report and weights. For a complete v1 rollback use a separate worktree at d8953a19415aee16ac90d12b28cd1a995c7a9143 and rebuild. Network formats differ.

See the [model card](model-card.md), [comparison](baseline-comparison.md), [experiment notes](optimization-report.md) and [benchmark](benchmark.json).

## Interface sources and checks

The public landing uses the [MEDINEST](https://dribbble.com/shots/27018651-MEDINEST-Healthcare-Website-Doctor-Appointment-Platform) palette and [doctor booking](https://dribbble.com/shots/26382071-Healthcare-Web-UI-Doctor-Booking-Website-Medical-Website) visual references. The workspace draws on [Clinico](https://dribbble.com/shots/26481376-Clinico-Dashboard-UX-UI-Design-for-Patient-Doctor-Management). The [Unsplash portrait](https://images.unsplash.com/photo-1612349317150-e413f6a5b16d) is illustrative and implies no affiliation. The pointer movement is an original GSAP interpretation of [Photo Drift](https://metalforge.xyz/photodrift). No MetalForge shader was bundled. Lenis is confined to the landing page. The React Bits BlurText component uses Motion.
