# PWA Validation · 31 December 2026

Verification of [manifest.ts](../web/src/app/manifest.ts), [sw.js](../web/public/sw.js), [connectivity.tsx](../web/src/app/connectivity.tsx), and [mobile-pwa.mjs](../web/tests/mobile-pwa.mjs) under Chromium `161.0.8219.4` Pixel 7 (`390 x 844`) emulation.

## Security & clinical privacy rule

The service worker (`web/public/sw.js`) is strictly network-only for navigation and never adds routes, `/api/*` payloads, Supabase credentials, signed URLs, or camera media to `Cache Storage`. Authenticated workspace features fail closed when offline and never claim offline clinical recording sync.

## Validation checks

| Check | Requirement | Expected behavior | Actual behavior & measurements | Status |
| --- | --- | --- | --- | --- |
| Manifest & icons | `manifest.webmanifest` served with standalone mode and sized icons | `display === "standalone"`, `theme_color`/`background_color`, valid `192x192` and `512x512` PNGs | Verified `display: "standalone"`, `192x192` (`/strideguard-192.png`) and `512x512` (`/strideguard-512.png`) natural image dimensions match exactly | `PASS` / `SIMULATED` |
| Service worker activation | Register `/sw.js` cleanly in production build | `navigator.serviceWorker.controller` active without precache bloat | Activated on `/` in production loopback server | `PASS` / `SIMULATED` |
| Offline indicator & API fail-closed | UI indicates loss of connectivity and backend calls reject safely | Banner reads `Offline · Reconnect before saving or pairing.`, `/api/identity` rejects cleanly | Verified online -> offline banner transition and rejected `/api/identity` fetch | `PASS` / `SIMULATED` |
| Offline navigation shell | Uncached navigation shows explicit non-destructive shell | Navigating to `/workspace` offline returns `503` minimal HTML (`"StrideGuard is offline"`, `cache-control: no-store`, strict CSP) | Received HTTP `503` with `StrideGuard is offline` heading and `"Retry StrideGuard"` recovery link | `PASS` / `SIMULATED` |
| Zero sensitive cache guarantee | Zero private records, auth tokens, or video in Cache Storage | `caches.keys()` returns `[]` | Verified `caches.keys()` equaled `[]` after full offline/online cycle | `PASS` / `SIMULATED` |
| Screen Wake Lock (`camera-setup.tsx`) | Optional keep-awake toggle during camera calibration | Renders toggle when `navigator.wakeLock` exists; releases sentinel cleanly on uncheck/unmount or sets accessible status notice if denied | Hook order lint bug resolved (`CAM-04`); code verified in TypeScript/ESLint; real OS wake-lock hardware suppression unverified headless | `PASS` (build/code; OS display sleep `NOT TESTED`) |
| Lighthouse PWA / Core Web Vitals (`lighthouserc.cjs`) | Passing Lighthouse CI gates on `/` | Perf `>=90`, A11y `>=95`, Best Practices `>=95`, SEO `>=95`, LCP `<=2500 ms`, CLS `<=0.1` | 3-run median: Perf `99`, A11y `100`, Best Practices `100`, SEO `100`, FCP `1,203.4 ms`, LCP `1,278.4 ms`, CLS `0.00061`, TBT `114.5 ms` | `PASS` |
| Physical iOS `Add to Home Screen` & Android APK/WebAPK installability prompt | OS home-screen launch & service worker update flow | Standalone launch without Safari/Chrome chrome & update prompt on new deploy | Update listener implemented in [connectivity.tsx](../web/src/app/connectivity.tsx); OS install prompt not testable in headless Playwright | `NOT TESTED` (`BLOCKED` — requires physical Android/iOS) |
