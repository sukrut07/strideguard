# Local performance measurements

31 December 2026 · macOS arm64 · Node 24.13 · Next 16.5.3 production Webpack · Chromium from Playwright · localhost. Lighthouse 13.9.1 mobile navigation, default simulated throttling, headless Chrome with GPU disabled. One cold lab navigation per build. Re-run using the Lighthouse CLI with --only-categories=performance,accessibility,seo and --chrome-flags="--headless --disable-gpu" on the root page.

|Metric|37c414f|Final feature build|Goal|
|---|---:|---:|---|
|Performance|99|100|≥90|
|Accessibility|100|100|≥95|
|SEO|100|100|≥95|
|LCP|1.587 s|1.205 s|≤2.5 s|
|CLS|0.000607|0.000607|≤0.1|
|Transferred bytes|718,056|656,429|Smaller|
|Total blocking time|72 ms|76 ms|Diagnostic only|
|INP|Unavailable|Unavailable|≤200 ms, open|

Intermediate LCP was 2.638 s before prioritizing the background and converting workflow illustrations. A second optimized run measured 1.322 s. Lab variability prevents attributing the entire delta to any one change. INP needs real interactions and field sampling. Automated scores do not prove WCAG conformance.

## Camera

Use web/tests/camera-performance.mjs with the three camera flags enabled at build time. Chromium synthetic video, 1440 × 900 viewport, no WebGL, nominal 15 FPS limit. Count 32 × 20 light-probe reads at inference start. The worker test also counts result messages. Frames can cross the measurement boundary.

- A separate default-flags build with the recovery scenario recorded 10 CPU starts/s and released its track. The default configuration remains below target.
- Original main thread averaged 10.5 starts/s over ten seconds. The first worker schedule averaged 12.3. The revised schedule averaged 15 starts and 15 results/s over ten seconds with a delayed model response and permission retry.
- CAMERA_SECONDS=30 TEST_CAMERA_LAB=true produced 449 starts and 450 results over the nominal 30-second interval. The captured track ended after Stop. No inference backlog above one was observed in the count comparison.
- The synthetic stream contains no representative full-body performance workload. The sustained 15 FPS target remains open on physical reference devices. Hardware delegate speed, thermal throttling, full-session memory, dropped frames during background recording and GPU power remain unmeasured. No speedup is claimed for GPU or OffscreenCanvas rendering.
- Preview pause, visibility, reduced motion and scroll checks passed. Track termination was verified for the synthetic stream. This does not establish universal cleanup across physical browsers or OS suspension.
