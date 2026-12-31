# Camera and pairing · 31 December 2026

## Methods

The Chromium endurance harness requests a fake camera, disables WebGL and runs the real MediaPipe CPU path. Timing begins at the 32 × 20 canvas light probe and ends at the next large canvas clear. It includes surrounding application work and excludes sensor-to-display latency. Initialization measures the enable click to the runtime indicator. Dropped frames come from video playback quality. Synthetic input cannot establish tracking accuracy on a person.

The 30-minute baseline was already running when this audit started. Its open page used the earlier scheduler. The new scheduler was tested independently for 60 seconds and 50 restarts. The long baseline cannot certify the new code for 30 minutes.

| Measurement | Earlier CPU run | Revised CPU run |
| --- | ---: | ---: |
| Short probe starts/s | 10.1 | 15.0 |
| Initialization | 805 ms | 842 ms |
| Duration | 30 min | 60.013 s |
| Probe-to-draw count | 18,749 | 905 |
| Mean probe-to-draw time | 13.86 ms | 11.48 ms |
| Playback drops | 0 | 0 |
| Maximum concurrent tracks | 1 | 1 |

The revised one-minute run sampled 708 listeners and 2,820 DOM nodes at both 30 and 60 seconds after garbage collection. Heap moved from 11.70 to 11.90 MB. In the separate 50-restart test, each stop ended all observed tracks. Each run used half a second of sampling after initialization. The testing harness checks page errors, advancing frames and loader cleanup.

Previously, four activations left four WASM scripts in the DOM. Between cycles 2 and 50 of the revised test the sampled node count stayed at 2,929 and the two endpoint listener counts were 721. Heap rose from 12.16 to 15.06 MB with forced collection. The loader leak is fixed. Longer repeated-start heap analysis remains necessary.

## Coverage and limits

- Camera startup tests exercised denied, missing, busy and unavailable devices, cancellation, permission timeout, late grants and disconnect. The detector test checked one active model after retry, listener cleanup, simulated visibility changes and stable reacquisition after an eight-second gap.
- Injected landmarks covered darkness, saturated empty frames, no body, multiple people, occlusion, invalid confidence, zero-length segments, entry, exit, translation and mirrored anatomical angles. The fixture's visibility of 0.99 is a test input. It is not a measured confidence statistic.
- A disposable demo build exercised missing model recovery, aspect fit at four orientations and sizes, mirror, fullscreen, focus, joint replay, camera restart, guided completion, clinician review, history and a 349,813-byte PDF. It uses synthetic landmarks, separate from real CPU inference.
- The WebRTC test claimed a local invitation in a second context, approved pairing, received video, disconnected and checked that the phone stream was inactive. It then completed a manual report. It used the invitation fragment directly. No physical QR scan was performed.
- Physical front/rear cameras, GPU hardware and GPU failure recovery, real tab suspension, calibrated overlay alignment, severe overexposure with a person, clothing and background diversity, actual network interruption and TURN relay remain unverified. Camera and microphone cleanup on real hardware needs a device run. No real patient data or physical camera was used.
