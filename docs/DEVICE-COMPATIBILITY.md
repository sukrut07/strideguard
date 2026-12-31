# Device & Browser Compatibility · 31 December 2026

Consolidated browser engine, responsive layout (`320 px` to `2560 px`), accessibility, zoom reflow, and physical hardware status ledger as of commit baseline ahead of `main`.

## Automated browser matrix (loopback `Next 16.5.3` on macOS arm64)

9 routes (`` / ``, `/documentation`, `/login`, `/signup`, `/reset`, `/profile`, `/workspace`, `/companion`, `/testing`) x 11 viewports (`320x568`, `360x800`, `390x844`, `412x915`, `768x1024`, `1024x768`, `1280x720`, `1366x768`, `1440x900`, `1920x1080`, `2560x1440`):

| Browser / platform | Layout checks (`viewport-matrix.mjs`) | Camera / interaction coverage | Accessibility & zoom | Status |
| --- | --- | --- | --- | --- |
| **Desktop & Mobile Chromium `161.0.8219.4`** | `99 / 99` (`0` overflow `>1 px`, `0` broken images, `0` pageerrors) | Pixel 7 (`30x` switches, `20x` rotations), Galaxy A55, Galaxy Tab S9, WebRTC 20-cycle pairing, 50x endurance, PWA offline shell, `model-benchmark`, `synthetic-demo` | `axe-journeys.mjs`: `0` WCAG 2.0/2.1/2.2 A/AA violations across 15 states (`10` checks `browser-zoom.mjs` 200%/400% passed) | `PASS` / `SIMULATED` |
| **Desktop & iOS-viewport WebKit `27.2`** | `99 / 99` (`0` overflow, `0` broken images, `0` pageerrors) | iPhone SE, iPhone 13, iPad Mini responsive layout, `Camera settings` drawer, `Flip · Switch camera` preference toggle (`Front camera preferred`) | Layout verified; MediaPipe pixel video stream `NOT TESTED` (Playwright WebKit lacks fake video feed flag) | `PASS` / `SIMULATED` (layout/UI; stream `NOT TESTED`) |
| **Playwright Firefox rev `1589`** | `0 / 99` executed | Exited before browser navigation with `"Could not find profile folder"` (`Nightly.app` launch failure on macOS host) | Blocked on macOS Firefox binary/profile mismatch | `BLOCKED` |

## Target physical devices & mobile browsers

| Target platform | Specific priority devices / browsers | Planned capability | Verification status |
| --- | --- | --- | --- |
| Android Chrome | OnePlus Nord series, Samsung Galaxy A series, Google Pixel devices, Redmi/Xiaomi, Android tablets, low-memory Android | `getUserMedia` rear lens + Torch/Zoom/Focus capabilities, `WakeLock`, WebRTC `/companion`, standalone PWA install | `NOT TESTED` (`BLOCKED` — requires physical Android devices) |
| Android Firefox & Samsung Internet | Android handsets | Standards `getUserMedia` fallback, capability omission handling (`?.`), portrait/landscape orientation reflow | `NOT TESTED` (`BLOCKED` — no hardware; desktop Firefox blocked on host) |
| iOS Safari & iOS Chrome (WKWebView) | iPhone SE, iPhone 13 and newer, iPads | HEVC/MOV recording (`test_mobile_video.py` verifies backend ingest), iOS Safari WebRTC camera switching, PWA `Add to Home Screen`, call interruption `mute`/`ended` recovery | `NOT TESTED` (`BLOCKED` — requires physical iOS devices) |
