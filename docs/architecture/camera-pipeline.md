# Diagram 3 — Live Camera Pipeline

**Scope:** Browser-only live camera capture, MediaPipe PoseLandmarker inference, quality gating, trial counting, and resource cleanup (`web/src/app/workspace/detector.ts`, `web/src/app/live/live.tsx`, `web/src/app/live/engine.ts`).

```mermaid
flowchart TD
  Start["User Clicks Enable Camera"] --> Perm["navigator.mediaDevices.getUserMedia"]
  Perm -->|"Denied / Missing / Busy"| Err["Stage: ERROR + Alert + Cleanup"]
  Perm -->|"Stream Active"| Track["Bind track.onended & devicechange"]
  Track --> InitModel["Load WASM & PoseLandmarker (GPU -> CPU Fallback, 30s Timeout)"]
  InitModel -->|"Timeout / Missing /vision"| Err
  InitModel -->|"Ready"| Loop["rVFC / rAF Frame Loop (Throttled 10–30 FPS)"]
  Loop --> Light{"Mean RGB >= 35?"}
  Light -->|"No"| Degraded["Status: Increase lighting"]
  Light -->|"Yes"| Detect["model.detectForVideo"]
  Detect --> Count{"poses.length == 1?"}
  Count -->|"0"| NoPerson["Status: No participant detected"]
  Count -->|"> 1"| Multi["Status: Multiple people visible (Latch Trial Conflict)"]
  Count -->|"1"| Vis{"Key Landmarks >= 0.55 & Inside Frame?"}
  Vis -->|"No"| FullBody["Status: Full body needed"]
  Vis -->|"Yes"| Ready["Status: Full body visible + Projected Angles"]
  Ready -->|"Trial Active"| Counter["Counter.feed (0.14s Dwell + Hip Displacement)"]
  Degraded --> Render["Canvas Skeleton Overlay (Mirrored Text Correction)"]
  NoPerson --> Render
  Multi --> Render
  FullBody --> Render
  Counter --> Render
  Render -->|"Tab Hidden / Stop / Unmount"| Cleanup["Stop Tracks, Cancel Loop, Close Model, Clear Canvas"]
```
