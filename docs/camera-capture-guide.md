# Camera Capture & Calibration Guide

> **Research & Clinical Safety Notice:** StrideGuard is a **research prototype**, not a medical device. Camera recordings and pose estimates do not establish clinical validity or replace an independent physical stopwatch and qualified clinician review ([Clinical Limitations](CLINICAL-LIMITATIONS.md)).

## Purpose and Scope

Standardized eye-level / tripod 2D video capture protocol covering both structured clinic/Timed Up and Go captures (`web/src/app/workspace/capture.tsx`) and live research webcam/edge sessions (`docs/presence-pipeline.md`).

---

## Spatial Layout & Course Geometry

```mermaid
flowchart LR
  StartZone["Start Buffer (1 m) + Chair"] -->|"First 2 Strides Discarded"| ActiveZone["Active Capture Zone (3 m Measured Path)"]
  ActiveZone -->|"Last Stride Discarded"| TurnZone["Turn & End Buffer (1 m)"]
  ActiveZone -. "3 to 4 m Perpendicular at ASIS Height" .-> LatCam["Lateral Camera (Sagittal View)"]
  TurnZone -. "Aligned on Walkway Centerline" .-> FrontCam["Frontal Camera (Coronal View)"]
  Light["Diffuse Front / Side Lighting (No Backlight)"] -.-> ActiveZone
  Wall["Matte Non-Reflective Backdrop"] -.-> ActiveZone
```

*Top-down spatial layout showing the ~5 m (15 ft) non-slip walkway, acceleration/deceleration stride buffers, perpendicular lateral camera, aligned frontal camera, lighting, and non-reflective backdrop.*

### Walkway & Tripod Specifications

- **Walkway Dimensions:** **~5 m (15 ft)** linear, flat, non-slip unobstructed corridor (`>= 1 m` lead-in buffer, `3 m` calibrated measurement path, `>= 1 m` turn/deceleration clearance). Avoid glossy floors, mirrors, and windows behind the participant.
- **Tripod Elevation & Level:** Bubble-leveled tripod set perpendicular to the walkway floor at **ASIS / pelvic height** (`~85–100 cm`, adjusted to participant stature) to minimize vertical perspective parallax on hip and shoulder roll.
- **Framing & Orientation:** Use **landscape (`16:9`)** orientation with rule-of-thirds / level gridlines enabled. Keep the entire body—from crown of head to heels and toes—inside the safe inner 80% of the frame across the whole capture zone.
- **Dual-View Standard vs. Single-Camera Fallback:**
  - **Lateral (sagittal) view (`3–4 m` perpendicular to walkway midpoint):** Captures Timed Up and Go travel span (`>= 30%` frame width calibration), forward head angle, sagittal trunk lean/stoop, knee flexion, ankle stance/swing timing, and mid-swing foot clearance.
  - **Frontal (coronal) view (aligned to walkway centerline):** Captures bilateral shoulder roll, pelvic obliquity, shoulder-hip divergence, lateral trunk tilt, and frontal step width.
  - **Single-camera fallback:** Lateral view only is supported for single-camera TUG (`capture.tsx`), with coronal symmetry metrics flagged lower-confidence unless 3D world depth is reliable.

---

## Camera & Exposure Settings Matrix

| Capture Device | Resolution & Frame Rate | Shutter & Focus Settings | Stabilization & Optics Notes |
|---|---|---|---|
| **Smartphone (Preferred Portable)** | `720p HD` at **`120 fps`+** slow-motion (or `1080p` at `60 fps` in moderate indoor light) | Lock AE/AF on pelvis depth before trial; enable constant CFR export if transcoding | Use main `1x` wide lens (`>= 24 mm` eq.); disable ultrawide lens, digital zoom, and cinematic stabilization crop (prevents edge warp) |
| **DSLR / Mirrorless / Action Cam** | `720p` or `1080p` at **`30` or `60 fps` constant (CFR)** | Manual exposure with **shutter speed `>= 1/250 s`** (`>= 1/500 s` for fast gait or fall drills); manual focus & white balance | Mount on tripod with optical IS off; verify zero variable frame rate (VFR) drops |
| **Webcam / Live Kiosk** | `720p` or `1080p` at **`>= 30 fps`** (`60 fps` preferred) | Disable auto low-light frame-rate drop; match anti-flicker (`50 Hz` or `60 Hz`) to local mains LEDs | Rigid chest-to-pelvis tripod mount; verify `>= 35` mean grayscale luminance before tracking |

> **High-FPS Lighting Rule:** Higher shutter speeds (`>= 1/250 s`) and `120 fps` capture shorten integration time per frame. Add diffuse front/overhead room lighting when frame brightness drops below mean pixel luminance `35` ([pose.py](../backend/vision/pose.py)).

---

## Participant Preparation, Protocol & Confounders

1. **Consent & Supervision:** Confirm informed recording consent and physical supervision readiness before enabling camera capture; keep bystanders outside frame boundaries.
2. **Clothing Contrast:** Request fitted, matte clothing contrasting with the backdrop so hip (`23/24`), knee (`25/26`), ankle (`27/28`), heel (`29/30`), and foot (`31/32`) outlines remain distinct. Avoid ankle-length skirts, loose coats, or reflective neon strips.
3. **Discarding Leading & Trailing Strides:** For steady-state gait asymmetry trials outside seated-to-seated TUG, discard the **first 2 accelerating strides** after gait initiation and the **last decelerating stride** before stopping or turning.
4. **Recording Confounders (`clinic.tsx` / `Conditions`):** Always log assistive devices (cane, walker, rollator), orthotics/braces, footwear changes, unilateral carried loads/bags, pain (`0–10`), fatigue (`0–10`), and partial lower-body occlusion so downstream analysis accurately downgrades reliability or applies the carrying-load guard.

---

## Diagnostic Troubleshooting Matrix

| Observed Symptom | Likely Root Cause | Concrete Remedy |
|---|---|---|
| Blurred feet/ankles or swapped L/R steps | Shutter speed `< 1/125 s` at `30 fps` under indoor light | Switch smartphone to `120 fps` or raise manual shutter to `>= 1/250 s` and add lighting |
| Dropped joints or `> 500 ms` tracking gaps | Baggy clothing, walker occlusion, or subject walking off frame edge | Back tripod up `0.5–1.0 m`, switch to fitted clothing, ensure `>= 30%` path clearance |
| Artificial `> 5°` lateral shoulder/hip tilt | Unlevel tripod or oblique non-perpendicular camera angle | Level tripod bubble axis; align sensor height to ASIS (`85–100 cm`) |
| Sudden false high-jerk or velocity spikes | Variable frame rate (VFR) capture or `<= 15 fps` drop in dim room | Disable VFR / auto low-light mode; verify resampling to uniform `30 Hz` ([keypoints.py](../backend/ml/presence/keypoints.py)) |
| Dark stripes / oscillating brightness | `50/60 Hz` indoor LED mains beat against fast shutter | Match camera anti-flicker (`50 Hz` or `60 Hz`) or lock shutter multiple of mains (`1/240 s` / `1/250 s`) |
| `"Camera moved. Use a fixed support."` rejection | Handheld shake or rolling shutter wobble | Place camera on rigid tripod or table; keep background edges stationary |

## Related Documentation

- [Measurements & TUG Protocol](measurements.md)
- [Camera Presence & Biomechanics Pipeline](presence-pipeline.md)
- [Clinician Workbench Guide](workbench.md)
