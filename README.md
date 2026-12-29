# StrideGuard

Supervised Timed Up and Go video review for clinicians. Research software. Keep a trained person beside the participant throughout. Stop if unsafe. Use independent stopwatch timing and professional judgement. No automated measurement has been clinically validated.

## Start here

After starting both services, open [Live Detection](http://localhost:3000/live) for a temporary preview or [the clinician dashboard](http://localhost:3000/workspace) for consented recording and history. The default local installation requires no login or token. Use public test media and synthetic identifiers only. A hosted installation requires Supabase and clinical governance before accepting identifiable data.

See the [studio and workspace guide](docs/workbench.md) for camera controls, evidence replay, display preferences and implementation details. The [verification record](docs/verification.md) covers automated tests, recorded inputs and outstanding validation.

## Architecture and delivery plan

1. Define owner isolation and retention boundaries in [SQL](supabase/migrations/001_core.sql). One Supabase Auth account owns each patient and associated assessments. Use pseudonymous identifiers.
2. Build the Python measurement engine. Decode video presentation timestamps with PyAV, inspect image quality with OpenCV, estimate 33 points with Pose Landmarker Full and reject incomplete phase sequences. Keep experimental ML separate from screening.
3. Connect FastAPI to Supabase Auth, PostgreSQL and a private video bucket. Queue work outside the HTTP request. Test with a disposable local workspace.
4. Ship the Next.js public library and authenticated clinician workspace with capture, evidence review, PDF printing and longitudinal review.
5. Verify builds, inference and workflow. Before clinical use, validate timing against independent raters across cameras, mobility aids, lighting and populations. Measure rejection rates and subgroup errors as well as agreement.

See the [CDC protocol](https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-tug-508.pdf). The older-adult screening threshold requires a valid supervised test. A shorter time cannot rule out a fall.

## Run locally

Requirements include Python 3.11, uv, Node 24, npm, curl and shasum. Start at the repository root. The tested machine used macOS on Apple Silicon. Download model weights before starting either service.

```sh
uv venv --python 3.11
uv pip install -r backend/requirements.txt
sh scripts/assets.sh
npm ci --prefix web
npm run assets --prefix web
```

For an isolated demo use two terminals. Keep both services on loopback. Use synthetic IDs and only public or appropriately authorised recordings. The local doctor dashboard opens without credentials when Supabase variables are absent. Files under data/open-demo are unencrypted. No demo records are prepopulated.

```sh
# Terminal A
umask 077
.venv/bin/uvicorn backend.main:app --host 127.0.0.1 --no-access-log
```

```sh
# Terminal B
npm run dev --prefix web -- -H 127.0.0.1
```

Open [the local workspace](http://localhost:3000/workspace). Use localhost in the browser to match the API origin policy. When finished, delete test patients from Patient history, stop both processes. Any local user can access the demo while it runs.

## Supabase and deployment

1. Use a dedicated development project. Apply both SQL files from supabase/migrations in numeric order through the SQL editor or your migration runner. Leave supabase/tests out of the hosted database. Confirm that recordings is private, upload size meets the intended limit and email confirmation redirects to your origin.
2. Copy .env.example to .env. Set SUPABASE_URL and the server-only SUPABASE_SERVICE_ROLE_KEY. Copy just the NEXT_PUBLIC entries into web/.env.local for native Next.js. Use the same project URL and its public key. Set NEXT_PUBLIC_SITE_URL to the canonical origin without a trailing slash, WEB_ORIGIN to the browser origin and NEXT_PUBLIC_API to the browser-accessible HTTPS API origin.
3. Start the API with the command below. Build after changing public settings. Confirm a new user can register, confirm email and sign in. For a restricted deployment provision clinician accounts externally and disable open sign-ups at the provider.
4. Use separate test accounts to exercise access denial for patients, clips, review notes and exports before any deployment. See [operations](docs/operations.md) for remaining controls.

```sh
set -a
. ./.env
set +a
.venv/bin/uvicorn backend.main:app --no-access-log
# In a separate terminal
npm run build --prefix web
npm start --prefix web
```

Alternatively use `docker compose up --build` after downloading the model and configuring .env. Compose reads the public Supabase URL from SUPABASE_URL. It binds both exposed ports to loopback for a local reverse proxy. The containers have not been executed on this machine.

## Repository guide

| Area | Responsibility |
|---|---|
| web/src/app | Public metadata, responsive home, guides and theme |
| web/src/app/workspace | Session boundary, overview, directory, review queue, capture, timeline and report |
| web/src/components | shadcn/ui button and React Bits BlurText with upstream licences in web |
| backend/main.py and store.py | Authenticated API, storage operations and background analysis |
| backend/vision and biomechanics | Video decoding, tracking, phase gates and measurements |
| backend/ml | Optional offline analysis of paired timing error |
| supabase | Migrations and disposable database isolation checks |
| scripts and data | Asset acquisition and ignored local downloads |

Read the [protocol and interpretation guide](docs/measurements.md), [verification record](docs/verification.md) and [operations guide](docs/operations.md) before evaluating the product.

## Run the MediaPipe demonstration

With the local environment configured and no Supabase settings, run the following from the project root. The clip is a public TensorFlow.js test recording. Each run saves a fresh local observation.

```sh
curl -fLsS https://raw.githubusercontent.com/tensorflow/tfjs-models/master/pose-detection/test_data/pose_squats.mp4 -o data/pose_squats.mp4
.venv/bin/python -m backend.demo
```

Open or refresh the doctor dashboard and choose **View MediaPipe results**. Inspect the measured angles and select a timestamp to seek to its source sample. Use Print / Save PDF to export the report. The demo cannot issue a TUG screen because the clip contains squats without a measured walking course or a Go cue.

## Live camera and local assistant

Open [Live detector](http://localhost:3000/live) from the local doctor dashboard. Click Start camera and grant video permission. No microphone is requested on this page. Switching tabs stops the preview. The separate consented TUG recorder uses the same detector with microphone access for cue review.

For free-text questions run Ollama on the same computer as FastAPI and install its small local model once.

```sh
ollama pull qwen2.5:0.5b
```

The camera assistant provides continuous framing feedback. Try “How well am I being tracked?” or “What are my knee angles?”. Local rules handle common setup, privacy and safety questions. Other questions go through FastAPI to the loopback Ollama endpoint. Qwen selects a measurement or guidance tool from a fixed list. The browser computes responses from the current camera readings. Model output cannot supply angle values or trigger recording. Selection can be incorrect. Use the manual check buttons if necessary. Do not enter patient details. Questions go to the local service, while camera images stay in the browser on this page.

Coverage means the proportion of analysed frames with one visible body, adequate lighting and key joints in view. Visibility uses a 0.55 threshold. The detector measures projected angles from image coordinates, so camera perspective matters. The page cannot determine clinical validity or whether walking is safe.

## Timed action plans

Open [Live assessment](http://localhost:3000/live) in local mode. Use test identifiers only. Open Timed actions, choose the movement and verify the participant in the camera panel. On narrow screens the controls appear below the camera. Start with the requested resting posture. Set the duration and target, confirm consent and supervision, then select Start timed action. The tone follows a three-second countdown. Maintain supervision and stop the trial if necessary. A stopped trial is unscored.

- Mobility review offers chair stands, bilateral arm raises and knee bends. Set 5–120 seconds and an individual repetition target. This is not a population benchmark.
- Parkinson’s follow-up offers left and right seated marches and bilateral arm raises. Select and start each task separately. Equal-duration left and right trials enable a descriptive comparison. The exercises have no validated severity score.
- CDC chair stand fixes the timer at 30 seconds. The supervisor verifies the standard protocol and enters the observed count and appropriate age and sex reference category. See [measurement details](docs/measurements.md).

The live assistant can explain the latest trial with “How did I perform?” and compare sides with “Compare my seated marches.” Results come from the browser’s measured signals and review rules. The local model routes questions and never invents a score. Interrupted or low-quality trials withhold interpretation.

Use one participant per page session. The report contains measured traces, action markers, quality coverage, review text and printable clinician notes. Select Print / Save PDF before leaving or refreshing. Live trials remain in memory, separate from saved patient TUG recordings. The demonstration is intentionally open on loopback. Do not publish it with patient data.

## Experimental pose research

See the [training guide and error analysis](docs/exercise-model.md) for dataset provenance, training commands, limitations and browser integration. The optional Movement preview has no role in clinical scoring.

The [v2 benchmark](docs/baseline-comparison.md) uses a 96-observation research model. Run `node web/tests/network.mjs` for saved parity probes and, after training, `node web/tests/benchmark.mjs` for live timing. The [release checks](docs/optimization-report.md) currently fail. No clinical use.

## Optical motion capture research

Run `./scripts/research.sh --profile research --live` after the [research setup](docs/research-report.md). The [audit](docs/dataset-audit.md) covers 297 recordings with separate internal and external participants. This offline ONNX model uses 3D markers and stays separate from the webcam and clinical workflows.
