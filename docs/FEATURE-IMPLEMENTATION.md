# Optional features

All flags default off. Set public flags before building the web app. Test only with fictional profiles on loopback. Clear flags and rebuild to revert. No schema change or model replacement.

|Flag|Where to try it|Limits|
|---|---|---|
|NEXT_PUBLIC_POSE_WORKER=true|Live Detection → Enable Camera|Requires Worker, OffscreenCanvas and ImageBitmap. Uses one in-flight frame. Startup errors return to the existing main-thread path. On a runtime error stop and retry.|
|NEXT_PUBLIC_PROFILE_DELEGATES=true|Worker startup with hardware WebGL2|Sequential CPU and GPU probe uses one warm-up and five timed synthetic frames per delegate. Reopens only the selected runtime. Median latency on a blank frame may differ from tracking. Software and unavailable WebGL skip profiling.|
|NEXT_PUBLIC_CAMERA_LAB=true|Live Detection → Quality, outside timed attempts|Experimental, local-only controls described below.|
|NEXT_PUBLIC_RESEARCH_SUMMARY=true|Research workspace → Evaluate a local prediction file|Also requires backend flag and dependencies. The button explicitly sends only aggregate counts.|

## Camera lab

1. Verify the camera mount and path. Check the setup box, then follow the existing lighting and framing cues. Read setup aloud requires a local English speech voice. The checklist does not certify the room or participant.
2. Inspect visible landmark count, full-body percentage, recent quality bars, runtime cost and rate. A bar represents one sample, with at most 120 recent readings. The rate starts after the first measuring interval.
3. When both knees are visible, compare raw projected angles and the absolute difference. Select raw, exponential, Kalman or One Euro for the illustration only. Low-confidence or missing segments are hidden. Rotate using the keyboard-accessible slider. Relative depth is a visual approximation with no calibrated 3D scale.
4. With permission pin a single reference pose. Restart the camera while remaining in Quality to compare with a dashed outline. Close the panel or choose Clear to discard. There is no cross-patient lookup, durable ghost replay or reconstruction from historical medical records.
5. Tag up to 100 occlusion, camera-motion or partial-view events. The JSON download includes elapsed milliseconds, the current status and a predefined label. Export and clear before a restart because elapsed time resets. No video, identifiers or coordinates enter the file.

## Aggregate research workflow

Install backend/requirements-copilot.txt alongside backend dependencies and set STRIDEGUARD_RESEARCH_SUMMARY=true. The existing researcher gate checks trusted app metadata or the restricted local demo. A clinician grant alone cannot enable this route. No hosted language model, database writes, prompt input, checkpoint storage or tracing are required.

POST /research/summary receives current and optional previous objects. Each has integer total, missing and correct fields. Only compare identical tasks and sampling protocols. A second file in the same panel can use the prior counts until Clear comparison. The graph orchestrates calibration availability, coverage, exact matches, percentage-point differences, evidence recalculation and typed reporting. Coverage uses observed rows over all rows. Exact matches use all rows including misses. Each numerical result names its source fields. The graph cannot independently verify submitted observations. Confidence calibration requires scores and stays in the offline study.

## Operational limits

Camera capture and guided sessions retain their own existing protocol controls. The recording watchdog waits for a visible page before declaring starvation. Explicit stop, revocation, physical disconnect and supervision rules still apply. The manual fallback remains available. No unsupported movement gained a counter. Test physical devices, relay paths and actual authenticated sessions before rollout.
