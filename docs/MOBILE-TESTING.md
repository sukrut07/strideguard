# Mobile Testing · 31 December 2026

Simulated mobile validation executed on Chromium `161.0.8219.4` and WebKit `27.2` (Playwright desktop emulation on macOS `arm64`, `darwin`, Next `16.5.3`, FastAPI demo backend with temporary storage). Physical smartphone hardware, carrier cellular handoff, and Playwright Firefox (`1589`, blocked on macOS profile launch) remain unverified.

## Status legend

`PASS` (automated assertions succeeded) · `FAIL` (defect or target miss) · `BLOCKED` (environment prevented execution) · `NOT TESTED` (requires physical hardware or external network) · `SIMULATED` (emulated viewport, fake stream, or mocked signaling) · `PHYSICALLY VERIFIED` (real smartphone hardware run; none in this cycle).

## Standalone mobile workflow matrix

| Device / profile | OS / browser | Camera type & resolution | Model | Backend env | Expected result | Actual result | Measurements | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Pixel 7 (emulated) | Android viewport / Chromium `161.0.8219.4` (macOS arm64) | Fake stream + mocked `facingMode: "environment"`, `1280x720@30fps`, `audio: false` | Pose Full (`pose.task`, CPU) | FastAPI local demo (`:8208`) | Mobile Live Detection defaults to rear camera, switches front/rear x30, handles 20 rotations, switches to `640x480` low-power, pauses cleanly, recovers from interruptions, stops with zero leaked tracks | All assertions passed; `0` page errors; `0` active tracks after stop; `0` post-stop frame probes | Init `847 ms`; after 30 flips + 20 rotations + lifecycle recovery: Listeners `722 -> 741`, Nodes `2920 -> 2987`, Heap `10.69 -> 10.69 MB`, peak tracks `1` | `PASS` / `SIMULATED` |
| Galaxy A55 (emulated) | Android viewport / Chromium `161.0.8219.4` (macOS arm64) | Fake stream, `1280x720@30fps`, `audio: false` | Pose Full (CPU) | FastAPI local demo | Rear preference, flip, orientation fit, low-power switch, pause/resume, interruption recovery, clean stop | All assertions passed; `0` horizontal overflow | Init `816 ms`; Listeners `722 -> 741`, Nodes `2809 -> 2985`, Heap `10.73 -> 10.50 MB` | `PASS` / `SIMULATED` |
| Galaxy Tab S9 (emulated) | Android tablet viewport / Chromium `161.0.8219.4` (macOS arm64) | Fake stream, `1280x720@30fps`, `audio: false` | Pose Full (CPU) | FastAPI local demo | Tablet portrait/landscape layout, camera settings drawer, flip, cleanup | All assertions passed; `0` overflow | Init `816 ms`; Listeners `722 -> 741`, Nodes `2809 -> 2985`, Heap `10.76 -> 10.62 MB` | `PASS` / `SIMULATED` |
| iPhone SE (emulated) | iOS viewport / WebKit `27.2` (macOS arm64) | Layout + lens preference only (WebKit has no synthetic `getUserMedia` pixel feed) | N/A (camera stream unmounted) | FastAPI local demo | Fits viewport without overflow; opens camera settings; Flip toggles `"Front camera preferred"` | Layout fit & Flip UI preference verified; `0` overflow | Rendered cleanly on `375x667` mobile viewport | `PASS` / `SIMULATED` (layout/UI only; WebKit stream `NOT TESTED`) |
| iPhone 13 (emulated) | iOS viewport / WebKit `27.2` (macOS arm64) | Layout + lens preference only | N/A | FastAPI local demo | Responsive fit & lens state toggle | Passed without overflow | Rendered cleanly on `390x844` mobile viewport | `PASS` / `SIMULATED` (layout/UI only) |
| iPad Mini (emulated) | iPadOS viewport / WebKit `27.2` (macOS arm64) | Layout + lens preference only | N/A | FastAPI local demo | Responsive tablet layout & lens toggle | Passed without overflow | Rendered cleanly on `768x1024` viewport | `PASS` / `SIMULATED` (layout/UI only) |
| Physical smartphones (`Android Chrome`, `Android Firefox`, `Samsung Internet`, `iOS Safari`, `iOS Chrome`, `OnePlus Nord`, `Redmi/Xiaomi`) | Physical Android / iOS hardware | Hardware front/rear lenses | Pose Full (WebGL GPU / CPU) | Hosted or staging API | Real camera startup `< 3 s`, real rear autofocus/torch/zoom, OS call interruption, thermal stability | Not executed in macOS desktop sandbox | Physical measurements unavailable (`—`) | `NOT TESTED` (`BLOCKED` — no hardware attached) |

## Network & responsiveness checks (Pixel 7 · `390x844`)

| Test script | Condition | Expected result | Actual result | Measurements | Status |
| --- | --- | --- | --- | --- | --- |
| `web/tests/network-profile.mjs` | 4G (`80 ms`, `4 Mbps` down / `1.5 Mbps` up) cold & warm | Clean load, INP `< 200 ms` | Passed cold, warm, and offline/online cycle | Cold: TTFB `80.9 ms`, FCP `300 ms`, LCP `300 ms`, CLS `0`, slowest interaction `40 ms`, JS `320,028 B`; Warm: LCP `128 ms`, slowest `32 ms` | `PASS` / `SIMULATED` |
| `web/tests/network-profile.mjs` | Slow 3G (`400 ms`, `400 kbps` down, `4x` CPU slowdown) | Usable shell, CLS `<= 0.1`, INP `< 200 ms` | Passed cold, warm, and offline recovery | Cold: TTFB `400.6 ms`, FCP `1,796 ms`, LCP `1,796 ms`, CLS `0.00062`, slowest interaction `40 ms`; Warm: LCP `1,740 ms`, slowest `40 ms` | `PASS` / `SIMULATED` |
| `web/tests/browser-zoom.mjs` | Chromium tab zoom `200%` and `400%` (`1280x960`) | Reflow to `640 px` & `320 px` CSS widths with `0` overflow | 10/10 route-zoom combinations (`home`, `login`, `signup`, `documentation`, `workspace`) passed | Horizontal overflow `<= 1 px` in all 10 checks | `PASS` / `SIMULATED` |

## Cross-references & limits

- Source tests: [mobile-camera.mjs](../web/tests/mobile-camera.mjs), [network-profile.mjs](../web/tests/network-profile.mjs), [viewport-matrix.mjs](../web/tests/viewport-matrix.mjs), [browser-zoom.mjs](../web/tests/browser-zoom.mjs).
- Physical hardware verification required before clinical deployment claims: see [Device compatibility](DEVICE-COMPATIBILITY.md) and [Camera bug register](CAMERA-BUG-REGISTER.md).
