# Verification record

## Reproduce

Use the root README setup. The research download includes large weights. Run the commands below from the repository root. Run the browser test against the local demo only. It creates and deletes its own test patient and writes a temporary screenshot and PDF under /tmp.

```sh
sh scripts/assets.sh research
uv pip install -r backend/ml/requirements.txt
.venv/bin/ruff check backend
.venv/bin/python -m pytest -q backend
npm ci --prefix supabase/tests
node supabase/tests/check.mjs
npm run lint --prefix web
npm run build --prefix web
ffmpeg -y -i data/pose_squats.mp4 -vf 'scale=432:768,pad=768:768:168:0:gray,fps=15' -pix_fmt yuv420p data/motion.y4m
ffmpeg -y -i data/pose_squats.mp4 -vf 'scale=432:768,fps=15' -pix_fmt yuv420p data/pose.y4m
# With the API and demo web server running
cd web
npx playwright install chromium
TEST_CAMERA=1 node tests/workflow.mjs
```

## Observed locally

| Check | Outcome |
|---|---|
| Python | 20 tests passed with optional research dependencies and assets. One Starlette TestClient deprecation warning. |
| Real pose clips | Google Full detected 33 points on 60/60 sampled frames of pose_1 and 65/65 of pose_squats. LiteRT Full also detected 33 on 60/60 for pose_1. Both clips failed the seated start check. Detection count does not measure joint accuracy. |
| Additional media | The SAIL-TUG public GIF and OpenCV vtest.avi triggered multiple-person rejection. No valid real TUG duration was established. |
| Synthetic tests | Controlled feature sequences exercised timing, speed, mirrored direction, insufficient steps, occlusion, jumps, missing cue and incomplete trials. Encoded dark and shifting texture clips exercised real video rejection. Screening boundary tests use explicitly constructed database records. |
| Database | Embedded PGlite applied both migrations, checked two-owner isolation and denied direct client update/delete privileges. Auth and storage schemas were stand-ins. |
| Browser | Chromium used a recorded clip as a virtual camera. Live MediaPipe detection, MediaRecorder preview decoding, separate MP4 upload, rejection, replay stepping, saved notes, PDF generation, and deletion passed. The PDF was checked for output size. |
| Public pages | Next production build, TypeScript, ESLint and Ruff passed. Public routes, workspace, robots, sitemap and Open Graph image returned HTTP 200. Checked canonical URLs, workspace noindex and 375 px viewport widths. |
| Packaging | YAML parsed. Docker was unavailable. No hosted Supabase project was configured. |

Native OpenCV and PyAV libraries emitted duplicate Objective-C class warnings on macOS. No crash occurred in these checks. Retest the selected binaries on each target. A passing virtual camera test does not verify physical hardware, spoken cue synchronisation, mobile codecs or session recovery. No clinical validation, complete real-world positive TUG workflow, formal accessibility audit, load test or production deployment has been performed.

## Assets and provenance

- [Google MediaPipe Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker) supplies the pinned Full bundle used in Python and the browser. [LiteRT community Full](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Full) is a separate comparison bundle.
- [ViTPose Base](https://huggingface.co/usyd-community/vitpose-base) weights and configuration were downloaded. The weights passed SHA-256 verification. No ViTPose benchmark was run.
- [Fudan SAIL-TUG](https://ibicas.fudan.edu.cn/08/31/c24697a264241/page.htm) supplied the keypoint JSON and parameter workbook. The original video and downsampled image archive links returned HTTP 404. The [author repository](https://github.com/hellboywyh/SAIL-TUG) requests direct contact for originals and hosts a public example GIF. No request was sent. The annotations use a different skeleton and are not paired with the missing videos here.
- [TensorFlow.js test data](https://github.com/tensorflow/tfjs-models/tree/master/pose-detection/test_data) provided the MP4 fixtures. [OpenCV vtest](https://github.com/opencv/opencv/blob/master/samples/data/vtest.avi) was an additional manual check. The [CDC assessment PDF](https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-tug-508.pdf) is protocol guidance.
- Downloads remain ignored under data. Confirm usage rights and research permissions independently before reuse. No recordings or weights are committed.

## Next validation study

Collect consented side-view TUG recordings with independently timed Go and seat contact. Separate participants across development and evaluation sets. Have two blinded reviewers annotate transitions and adjudicate disagreements. Report absolute timing error, signed bias, limits of agreement, rejection fraction, missed turns and inter-rater variability. Stratify by camera, mobility aid and supervision visibility. Compare cadence with labelled contacts before clinical interpretation.

For paired visits run `.venv/bin/python -m backend.ml.audit path/to/paired.csv`. Required columns are participant, estimate_s, stopwatch_s, coverage, median_visibility, fps, path_fraction and mean_luminance. Supply measured quality features and pseudonymous groups. Five participant groups are the minimum for the cross-validation splitter. A useful study requires a separately justified sample size. The offline XGBoost model estimates absolute timing disagreement. SHAP summarises feature contributions on held-out groups. Only synthetic smoke tests were performed. No output from this experiment affects a patient report.

## Live assistant regression

The expanded backend suite passed 20 tests. With the local API, web server, Ollama model and motion.y4m fixture already available, run the following from web.

```sh
node tests/live.mjs
TEST_CAMERA=1 node tests/workflow.mjs
```

Chromium replayed a real squat recording through a virtual camera. Verified visible joint measurements, automatic framing guidance, real Ollama routing to angles and tracking, four explicit question rules and camera release. The consented recorder also passed the preview and upload workflow. These checks do not validate clinical accuracy, sustained frame rate, or the user's physical camera permissions.

## Timed assessment checks

Use Node 24 and the earlier research fixture installation. The following command preserves the portrait clip’s aspect ratio while placing it in a square virtual camera stream. The script uses the real MediaPipe browser model and the local FastAPI service.

```sh
ffmpeg -y -i data/pose_squats.mp4 -vf 'scale=432:768,pad=768:768:168:0:gray,fps=15' -pix_fmt yuv420p data/motion.y4m
cd web
node tests/engine.mjs
node tests/timed.mjs
```

The engine suite checks controlled movement traces for five actions, early stops, gaps, all CDC age bands and manual confirmation. These are software checks. The timed browser test sets a ten-second knee-bend window, verifies at least one measured event, requests the latest interpretation, checks the plot time axis and exports data/StrideGuard-session.pdf. It also checks the 30-second duration lock and Parkinson’s action selection. Camera startup and frame phase can change the observed count. No standard clinical trial was performed on a participant. Arm raises, seated marches and chair stands still need independent human annotation and validation on real subjects.

The public route checks cover the home page, desktop and mobile workspace, live detector, canonical sitemap, llms.txt, robots.txt, manifest and singular robot.txt redirect. All private camera and workspace routes are excluded from search indexing. Crawler rules do not provide access control.

## Workbench revision · 29 December 2026

Run the current production build on localhost with the separate API, local Ollama model, both Y4M fixtures above and the labelled demo from the README. Use the open test workspace only. The evidence test requires the stored demo. From web run the following.

```sh
node tests/access.mjs
node tests/evidence.mjs
TEST_CAMERA=1 node tests/workflow.mjs
node tests/live.mjs
node tests/timed.mjs
node tests/studio.mjs
```

| Check | Observed result |
|---|---|
| Build and analysis | Production Next.js build, TypeScript, ESLint, Ruff, 20 Python tests, PGlite database checks and movement engine tests passed. Next.js ignored a separate lockfile outside the repository. |
| Camera recovery | Simulated a one-shot permission denial, returned HTTP 404 for the model and retried. Chromium then used real Full inference on the recorded portrait clip. Mirror control, fitted video and canvas geometry, rotation, focus mode, fullscreen, joint replay, restart and stream release passed. This checks rendering geometry, not anatomical ground truth. |
| Live action | Chromium CPU inference detected two knee bends in the final ten-second virtual-camera run. The PDF was created locally. This count is specific to the recording and sample window. The local assistant routed tracking and knee questions to measured tools. |
| Recording and report | Camera capture decoded successfully. A separate squat upload was rejected as a TUG. Notes, printing and deletion passed. The stored demo passed all four chart selections, table seeking, playback speed, fullscreen, reload and layout checks at 320, 390, 768 and 1280 pixels. The final evidence test passed twice after waiting for deferred sample rows. |
| Accessibility | Automated axe WCAG A/AA checks on home, documentation, idle studio and workspace in both themes at 1360 px reported no violations in the configured rules. No horizontal document overflow at 320, 375, 390, 768, 1024, 1280, 1440 and 1920 px. Command palette, persisted motion setting and back/forward navigation passed. Test with screen readers and real touch devices before deployment. |
| Public performance | Lighthouse 13.9.1 mobile on the local production homepage scored 100 performance, 100 accessibility, 100 best practices and 100 SEO on the final run. The earlier run scored 97 performance and 100 in the other categories. Local lab scores are sensitive to load and cannot predict field performance. |
| Indexing resources | Sitemap contained 12 public URLs. Both robots spellings, llms.txt, sitemap, web manifest and Open Graph image returned 200 after redirects. |

The previous stretched camera fixture intermittently lost ankle visibility. The revised recording tests preserve aspect ratio with neutral padding. Software GPU inference also caused long gaps on the headless browser. The detector now prefers CPU on recognised software WebGL renderers. The quality gate was retained. The operating system permission dialog, actual device swaps, hardware acceleration, mobile Safari, hosted Supabase sessions, Docker deployment and a consented positive TUG with independent stopwatch labels remain unverified.

## Audit and hardening verification · 30 December 2026

Updated verification on branch `upgrade/strideguard-comprehensive-audit` across the hardened stack:

- **Backend (`pytest` & `ruff`):** `34 passed` across `test_api.py`, `test_audit.py`, `test_exercise.py`, `test_inference.py`, `test_mocap.py`, `test_optical_export.py`, `test_security_and_jobs.py`, and `test_tug.py`; `.venv/bin/ruff check backend` passed cleanly.
- **Database (`node supabase/tests/check.mjs`):** Embedded PGlite applied `001_core.sql`, `002_api_writes.sql`, and `003_security_jobs_audit.sql` and passed all 7 isolation, constraint, private-bucket, and cascade checks in `verify.sql`.
- **Frontend unit suites (`npm run test:unit --prefix web`):** `engine.mjs`, `network.mjs` (98 parity probes), and `optical.mjs` all passed with `MODULE_TYPELESS_PACKAGE_JSON` eliminated (`"type": "module"`).
- **Playwright post-audit (`post_audit.mjs` on isolated `localhost:3100` / `127.0.0.1:8100`):** Verified `0` console/page/HTTP errors, `0` horizontal overflow across `320`, `375`, `390`, `430`, `768`, `1024`, `1280`, `1440`, and `1920 px`, and `0` `axe-core` WCAG A/AA violations across all 7 tested routes and all 4 tested visual modes (`light`, `dark`, `light-contrast`, `mobile375`).
- **E2E upgrade regression suite (`web/tests/upgrade-regression.mjs`):** Verified live camera `Session report` scroll keeping `#Live-Detection` and active camera stream, `Capture` `<30%` path and invalid Go cue validation, backend `415` container rejection, job cancellation and `failed`/`cancelled` review suppression + delete (`404`), theme `aria-pressed` + pre-paint dark bootstrap with zero hydration errors, `prefers-reduced-motion` pause in `StridePreview`, and SEO canonical/`JSON-LD`/`X-Robots-Tag`/sitemap/`404` checks.
- **Research release gates (`node web/tests/benchmark.mjs --gate`):** Intentionally exit nonzero (`failed` targets preserved honestly in [OPTIMIZATION-REPORT.md](OPTIMIZATION-REPORT.md) and [research-report.md](research-report.md)); experimental models remain strictly isolated from clinical TUG scoring.
