# Recording and interpretation

## Supervised protocol

Follow the [CDC STEADI Timed Up and Go sheet](https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-tug-508.pdf). Explain recording, microphone capture, retention and withdrawal. Obtain consent before opening the camera. Use a standard armchair and a clear level route. Measure three metres from the chair to a visible floor mark. Allow usual footwear and walking aid. A trained supervisor must remain beside the participant. Prioritise assistance over finishing the recording. If the supervisor is detected as another person, accept rejection and use independent observation. Never move the supervisor away to satisfy tracking.

Keep the camera fixed, level, perpendicular to the route and far enough away to show head and feet at both ends. Avoid wide-angle distortion. Film an initial seated hold, say Go, then observe rising, walking at a normal pace, turning at the line, returning and sitting back down. Start the stopwatch on Go and stop when seated again. Leave a seated tail. If the browser cue is delayed or inaudible, repeat under supervision. Check audio and set the true Go offset. Browser speech start is only an initial estimate. Stop and repeat a compromised trial when safe.

## Measurement pipeline

PyAV decodes video presentation timestamps relative to the first frame (`backend/vision/pose.py`). Empty or zero-frame streams fail immediately. Container EXIF/display rotation metadata is inspected via `_stream_rotation` and rotated consistently with `cv2.rotate` prior to pose inference. Frames failing dark-luminance thresholds skip MediaPipe invocation early, and rejection summaries consistently include sampled `"frames"` diagnostics rather than discarding frame metadata.

The engine considers samples at least 49 ms apart, so frame controls navigate analysed samples (~15 samples/second from a 30 fps source). Coordinates are normalized to the displayed image. Preview mirroring only changes display orientation; chair and line markers stay anchored to unmirrored scene coordinates. The signed progress coordinate `(hip_x - chair_x) / (line_x - chair_x)` supports left-to-right or right-to-left travel.

MediaPipe Full returns `x`, `y`, relative `z`, and `visibility` for 33 points. Projected 2D geometry uses pixel-scaled `x` and `y`. Minimum visibility (`0.55` on key joints), in-frame nose and ankles, luminance bounds, and single-person checks gate measurement. At least 90% of samples must remain usable; gaps above 250 ms reject the trial. Phase detection (`backend/biomechanics/tug.py`) enforces timestamp monotonicity, non-zero path span, valid Go cue offsets (`0.4–90 s`), and sustained evidence (`>= 2` frames) across phase transitions.

## How to read results

- The verified Go cue (`cue`) starts the trial timeline. Mean projected knee angle over `150°` estimates standing; hip progression beyond `13%` marks outbound walk (`backend/biomechanics/tug.py`). The `90%` and `89%` thresholds bound the turn zone with required excursion reaching `96%`.
- Near the chair (`<= 145°` then `<= 130°`), sustained knee flexion (`>= 2` consecutive usable samples and minimum dwell duration) estimates sit-down completion. Seat contact is inferred visually and requires verification against video playback and stopwatch timing.
- Walking speed averages central steady-state passes along the measured 3 m path assuming perpendicular framing. Linear pixel scaling cannot correct perspective skew or camera lens distortion.
- Alternating peaks of ankle separation provide tentative step intervals (`0.25–1.6 s`, minimum three valid intervals per side) for descriptive cadence, variability, and asymmetry metrics.
- Trunk tilt uses shoulder and hip midpoints relative to vertical. Rise delay reflects `10°` change from seated baseline and cannot independently diagnose freezing of gait.
- Screening (`>= 12 s` STEADI threshold note) is withheld unless TUG status is `"complete"`, the older-adult protocol flag is set, and a verified clinician has confirmed review (`reviewed = true`). Failed or cancelled visits never expose screening notices or confirmation controls.

Compare equivalent footwear, aids, assistance, chair height, surface, route, and camera placement before reviewing longitudinal trends.

## Live trials and decision rules

Each live action uses a monotonic clock, a three-second preparation countdown, and a start cue (`web/src/app/live/engine.ts`). Key joints must maintain visibility `>= 0.55` within a single-person scene, and target/start postures must hold cleanly before advancing.

| Mode | Entry & rule summary |
|---|---|
| Chair stand (`chair_stand`) | Mean knee angle `<= 120°` followed by `>= 155°` and `>= 4%` upward hip travel |
| Knee bend (`knee_bend`) | Reverse knee transition (`>= 155°` to `<= 120°`) with `>= 3.5%` downward hip travel |
| Arm raise (`arm_raise`) | Both wrists below shoulders (`> 40%` torso height) then above (`> 8%` torso height) |
| Seated march (left / right) | Selected knee starts `< 6%` above hip, rises `> 19%` of torso height, returns before repeating |
| CDC 30s chair stand (`cdc_chair_stand`) | Fixed 30-second countdown; requires independent stopwatch and manual verified count against published sex/age lower limits (`web/tests/engine.mjs`) |
| Squat pattern research (`research_preview`) | Experimental v2 MLP research indicator only (`96`-frame window); isolated from counts, patients, and clinical reports (`model-card.md`) |

All live thresholds are engineering heuristics rather than diagnostic instruments. Multiple-person frames, tracking gaps (`> 600 ms`), low usable rates, or early stops suppress automatic scoring while preserving safety guidance.

## Related documentation

- [Verification record](verification.md)
- [Clinical limitations](CLINICAL-LIMITATIONS.md)
- [Workbench guide](workbench.md)

### CDC 30-second chair stand

Consult the [CDC STEADI assessment](https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-30sec-508.pdf). Use an independent stopwatch. Count full stands and include the final rise if more than halfway to standing at the deadline. If arm support is required stop and document zero manually. Interrupted video remains unscored. An automatic repetition count never activates a clinical reference comparison.

For ages 60–64, 65–69, 70–74, 75–79, 80–84, 85–89 and 90–94 respectively, the published lower limits are 14, 12, 12, 11, 10, 8 and 7 stands for men and 12, 11, 10, 10, 9, 8 and 4 for women. Only verified manual counts strictly below the applicable lower limit trigger the below-average message. Withhold comparison if the protocol or category does not apply.

### Parkinson’s follow-up

A clinician selects appropriate actions for an established care plan. The report compares only the most recent usable seated marches of equal duration on each side. The comparison is descriptive. It cannot determine disease onset, progression, diagnosis or individual probability. See the [Parkinson’s Foundation diagnostic overview](https://www.parkinson.org/understanding-parkinsons/getting-diagnosed).
