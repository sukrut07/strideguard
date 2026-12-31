# MediaPipe Benchmarks · 31 December 2026

Benchmarks measured on Chromium `161.0.8219.4` on macOS `arm64` (`darwin`) against headless CPU WASM (`--disable-webgl`). Because WebGL GPU delegation, physical smartphone NPU/GPU paths, and battery/thermal telemetry require physical mobile hardware, desktop Chromium CPU numbers measure software WASM baselines only.

## Pose Landmarker variant comparison (`tests/model-benchmark.mjs`)

Input clip: `data/pose_squats.mp4` (`720 x 1280` pixels), `100` uniformly sampled frames for timing & coverage plus `25` static tail frames (`i > 104`) measuring frame-to-frame pixel/depth delta when the input frame is stationary. Temporary `pose_landmarker_lite.task` and `pose_landmarker_heavy.task` binaries were fetched to `/tmp/` for benchmarking only and removed afterward; production ships **Pose Full** (`pose.task`, SHA-256 `5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1`).

| Model variant | Init time (ms) | Mean latency (ms) | p95 latency (ms) | Target (`p95 < 65 ms`) | Pose detected (/100) | Full body visible >=0.55 (/100) | Static jitter (px / Z) | Chromium `TaskDuration` (s) | JS Heap after (MB) | Status |
| --- | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | --- |
| **Pose Landmarker Lite** | `289.2` | `21.34` | `21.3` | Met | `100` | `100` | `0.00 / 0.000` | `2.737` | `5.42` | `PASS` / `SIMULATED` |
| **Pose Landmarker Full** (`pose.task` production) | `324.7` | `27.91` | `27.9` | Met | `100` | `100` | `0.00 / 0.000` | `3.556` | `5.42` | `PASS` / `SIMULATED` |
| **Pose Landmarker Heavy** | `458.1` | `82.52` | `82.8` | Exceeded (`> 65 ms`) | `100` | `35` (knees 25/26 seen `50`/`57`) | `0.00 / 0.000` | `10.394` | `5.24` | `FAIL` (`p95` target miss on CPU) |

**Engineering takeaway:** **Pose Full** stays safely inside the `65 ms` latency budget (`27.9 ms` p95 on desktop arm64 CPU WASM) with `100/100` full-body visibility across squats, whereas **Heavy** triples CPU work (`10.39 s` vs `3.56 s`), misses the `65 ms` p95 target (`82.8 ms`), and drops lower-leg knee/ankle visibility above `0.55` on deep squat frames (`35/100` full-body).

## Adaptive live capture profiles (`live.tsx` & `detector.ts`)

Profiles adjust capture resolution and inference frequency ceiling **only outside timed trials** (`disabled={timed || wireless}` prevents mid-session protocol shifts):

| Profile | Preferred capture | Inference rate cap | Live status |
| --- | --- | --- | --- |
| **Low power** | `640 x 480` | `10 FPS` | Verified in `mobile-camera.mjs` (`width.ideal === 640` switch) |
| **Balanced (default)** | `1280 x 720` | `15 FPS` | `904` frames in `60.026 s` (`15.06 fps`), mean probe-to-draw `13.94 ms`, `0` drops |
| **High** | `1920 x 1080` | `30 FPS` | Config available in UI (`Settings -> Capture profile`) |

## Worker & endurance measurements (`camera-endurance.mjs`)

| Run | Duration / cycles | Init time (ms) | Mean probe-to-draw (ms) | Listeners (start -> end) | DOM nodes (start -> end) | JS Heap after GC (MB) | Status |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Sustained CPU (`60 s`) | `60.026 s` (`904` frames) | `807` | `13.94` (`0` drops) | `725 -> 725` | `2930 -> 2930` | `11.81 -> 12.01` | `PASS` / `SIMULATED` |
| Rapid start/stop (`50` cycles) | `50 x 0.5 s` (`763` total frames) | `801–828` | `18.08 -> 17.01` (`0` drops) | `747 -> 738` | `2823 -> 2823` | `11.81 -> 15.12` (`+3.31`) | `PASS` / `SIMULATED` (`CAM-07` heap growth note) |
| Opt-in Worker (`pose.worker.ts`) | Sequenced GPU/CPU delegate probe | — | `OffscreenCanvas` + single-flight `ImageBitmap` | `1` worker | Bounded queue (`maxWidth 640/960`) | Feature-gated (`NEXT_PUBLIC_POSE_WORKER`) | See [feature implementation](FEATURE-IMPLEMENTATION.md) |
| `30-minute` soak on final build / physical GPU / thermal / battery | `1800 s` | `—` | `—` | `—` | `—` | `—` | `NOT TESTED` on final build (`BLOCKED` physically for phone GPU/thermal/battery) |
