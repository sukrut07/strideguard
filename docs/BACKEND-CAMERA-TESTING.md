# Backend Camera & Video Pipeline Testing · 31 December 2026

Verification of FastAPI camera rendezvous ([backend/pairing.py](../backend/pairing.py)), consented video upload/probing ([backend/main.py](../backend/main.py)), and PyAV/MediaPipe backend video processing ([backend/vision/pose.py](../backend/vision/pose.py)).

## Test suite summary

| Suite / check | Environment | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- |
| `.venv/bin/ruff check backend` | Python `3.11.14`, macOS arm64 | Zero lint errors across `backend/` | `All checks passed!` (`I001` import order fix applied in `test_mobile_video.py`) | `PASS` |
| `.venv/bin/pytest -v` | Python `3.11.14`, FFmpeg (`/opt/homebrew/bin/ffmpeg`), local demo & temp stores | All camera, container, VFR, rotation, job recovery, and security checks pass | **75 passed, 1 skipped** (`test_summary` skipped because optional `langgraph` is not in `.venv`) | `PASS` (`1` optional skip) |
| `node supabase/tests/check.mjs` | Node `24.13.0`, PGlite WASM | Migrations & RLS policies pass isolation assertions | `database checks passed` | `PASS` |
| `node tests/vercel-proxy.mjs` (`BASE_URL=http://localhost:3200`) | Next.js `16.5.3` -> FastAPI `:8208` | Same-origin `/api/[...path]` forwards `/health`, `/patients`, `/visits`, `X-Total-Count`, `X-Robots-Tag`, and HTTP 206 `Range` byte requests | Passed end-to-end | `PASS` / `SIMULATED` |

## Synthetic mobile video container & decoding matrix (`test_mobile_video.py`)

All containers below were synthesized offline with `ffmpeg` (`-an` silent where noted) and tested through both `_probe_video()` and `backend.vision.pose.run()`:

| Scenario | Codec / resolution / flags | Expected result | Actual result | Status |
| --- | --- | --- | --- | --- |
| Low-res MP4 portrait/tiny | `mp4` / `libx264` / `64x48` / `30 fps` / `-an` | Probe succeeds; dark frame flagged `"Low light"`; timestamps sampled at `[0, 2/30, ...]` (`abs <= 0.001 s`); `"knee"` suppressed | Passed | `PASS` |
| Full-HD MP4 landscape | `mp4` / `libx264` / `1920x1080` / `30 fps` / `-an` | Decoded without memory spike; `"Low light"` safety suppression active | Passed | `PASS` |
| QuickTime MOV portrait H.264 | `mov` / `libx264` / `360x640` / `-an` | Accepted & sampled identically | Passed | `PASS` |
| QuickTime MOV HEVC | `mov` / `libx265` / `320x240` / `-an` | HEVC decoded cleanly via PyAV | Passed | `PASS` |
| WebM VP8 | `webm` / `libvpx` / `640x360` / `-an` | EBML header validated (`1a45dfa3`); sampled cleanly | Passed | `PASS` |
| WebM VP9 portrait | `webm` / `libvpx-vp9` / `360x640` / `-an` | VP9 decoded & sampled cleanly | Passed | `PASS` |
| Variable Frame Rate (VFR) | `mp4` / `libx264` / `-fps_mode vfr` (frames `0, 3, 9, 12` at 30 Hz) | Exact extracted PTS timestamps `[0, 0.1, 0.3, 0.4]` | Passed | `PASS` |
| Display-matrix rotation | `mov` (`-display_rotation 90/180/270`, asymmetric white test box at `(0,0)`) | `_stream_rotation` + `-getattr(f, "rotation", 0)` matches `ffmpeg` auto-rotated RGB output (`mean abs diff < 2`) | Passed across all 3 angles (`(320, 240, 3)` for 90/270; `(240, 320, 3)` for 180) | `PASS` |
| Empty, truncated & bad MIME | `0 B` file, truncated `ftypisom`, `video/unknown` | Rejected cleanly with HTTP `415` | Passed | `PASS` |
| Audio-only MP4, `> 90 s` recording, temp cleanup | Audio-only AAC `.mp4`, `92 s` MP4, upload via `POST /patients/{id}/visits` | Audio-only -> HTTP `415`; `92 s` -> HTTP `422`; `*.upload` temp files deleted in `finally` | Passed (`0` temp files left behind) | `PASS` |
| Degenerate landmark geometry | `pose.features()` on coincident points, `15`-landmark list, `NaN` coordinate | Returns `{}` rather than `NaN` or division-by-zero | Passed | `PASS` |

## WebRTC rendezvous & upload security tests (`test_api.py` & `test_security_and_jobs.py`)

| Check | Expected & verified behavior | Status |
| --- | --- | --- |
| `test_mobile_pair_expiry_restart_and_owner` | Owner isolation on `/camera/host` (`410` for non-owner), store restart reload (`store.cache_clear()`), 120s invite expiry (`410`), one-time host `approve` & guest `answer` consumption (`410` replay), 1800s post-approve TTL | `PASS` |
| `test_pairing` | 5 max active invitations per owner (`429` on 6th), invite + guest secret hashing | `PASS` |
| `test_upload_validation_cancellation_and_audit` | Rejects mismatched MIME (`415`), corrupt container (`415`), `>100 MiB` streaming abort (`413`), narrow calibration `<0.3` (`422`), scrubs patient labels from `/audit` | `PASS` |
| `test_job_recovery_retry_and_cancellation` | Reclaims expired worker leases back to `"queued"`, marks exhausted retries `"failed"`, supports `/visits/{id}/cancel` and `/withdraw-consent` (`404` deletion) | `PASS` |
| `test_direct_storage_upload_serverless_process_and_range_cap` | Presigned Storage upload flow, serverless `POST /visits/{id}/process`, `VERCEL=1` 2 MiB `Range` cap, `Idempotency-Key` duplicate prevention | `PASS` |
| Concurrent local load (`test_local_concurrent_records`) | 128 requests across 4 threads (creates, updates, cache-cleared reads) return HTTP `200` with `Cache-Control: no-store` | `PASS` |
