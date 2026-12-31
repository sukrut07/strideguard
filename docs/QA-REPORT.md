# StrideGuard end-to-end audit · 31 December 2026

**Hold production release.** The tested prototype flows work on loopback. No reproducible P0 or P1 remained in the tested scope. Firefox, physical camera testing, hosted identity and cross-account integration are still release gaps. Clinical validity has not been established.

| Result | Count |
| --- | ---: |
| Executed | 427 |
| Passed | 426 |
| Failed | 1 |
| Blocked before execution | 99 |
| Product defects | 7 |
| Fixed | 6 |
| Open | 1 |

The [execution ledger](REGRESSION-REPORT.md) defines the units. The one failed evaluation is a sit and stand counted as a knee bend. That case is visible in the matrix even though the regression script exits successfully. The app now warns about the ambiguity. Continue independent timing and clinician confirmation. The [bug register](BUG-REGISTER.md) distinguishes two additional test harness repairs from product defects.

## Browser coverage

| Browser | Layout checks | Interaction coverage |
| --- | --- | --- |
| Chromium 161 | 99/99 passed | Auth, role changes, navigation, chart and video review, guidance, camera, pairing, PDF, recovery and zoom |
| WebKit 27.2 | 99/99 passed | Nine-route responsive smoke only |
| Firefox, Playwright revision 1589 | 99 blocked | Exited before navigation with “Could not find profile folder” on this Mac, including an explicit temporary profile |

Sizes were 320 × 568, 360 × 800, 390 × 844, 412 × 915, 768 × 1024, 1024 × 768, 1280 × 720, 1366 × 768, 1440 × 900, 1920 × 1080 and 2560 × 1440. The matrix checks document overflow, rendered text, image failures and page errors. All 36 PNGs at widths 320 and 1440 matched the earlier local baseline byte for byte. The separate Chromium route audit checked 26 paths and 25 linked paths. This sampling does not cover every control or internal overlap.

## Scope and findings

The public homepage returned HTTP 200 in Chromium with the expected title. Production checks stopped there. Local Playwright exercised registration, password recovery, mocked Google handoff, profile, dashboard, fictional patient records, assessment entry, history, live and guided workflows, reports and settings. The paired journey exercised personal manual entry, guardian observation, fitness library and research import. Real OAuth completion, email delivery, every workspace control and draft persistence after navigation remain unverified.

FastAPI and PGlite checked invalid requests, retry identity, persistence, role and ownership boundaries, synthetic pairing and local concurrent updates. Seven sensitive routes returned private, no-store and noindex. The expired identity test returned to sign-in across reload. Hosted Supabase sharing and revocation, database outages, log redaction across deployed services and real device permissions still require staging evidence.

Final median Lighthouse scores were 100 across the four categories. Median LCP was 1.204 s, CLS 0.00061 and blocking time 74 ms. One concurrent run missed the performance target with 72. The short CPU camera test improved from 10.1 to 15.0 probes per second. The long baseline used the earlier scheduler. Repeat the 30-minute test on the revised build and investigate the remaining heap growth before release.

## Evidence

- [Performance and profiling](PERFORMANCE-REPORT.md)
- [Camera and WebRTC testing](CAMERA-TESTING.md)
- [Mobile, camera & WebRTC deliverables](CAMERA-VALIDATION.md)
- [Movement evaluation and confusion matrix](AI-VALIDATION.md)
- [Accessibility and keyboard checks](ACCESSIBILITY-REPORT.md)
- [Clinical limitations](CLINICAL-LIMITATIONS.md)

The baseline audit runs on `qa/end-to-end` were followed by the mobile-camera, WebRTC, PWA, FFmpeg backend video, and MediaPipe Lite/Full/Heavy benchmark verification on `qa/mobile-camera` (fast-forwarded to `main` once validated). No automatic deployment was triggered by the verification scripts.
