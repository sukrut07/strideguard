# Performance Measurements & Optimization

## Purpose and Scope

Tracks frontend bundle optimization, dynamic splitting of heavy computer-vision and charting libraries, hydration stability, animation cost controls, and measured browser lab timings before and after refactoring.

## Relevant Implementation Files

- [web/src/app/metrics.tsx](../web/src/app/metrics.tsx) & [web/src/app/metrics-chart.tsx](../web/src/app/metrics-chart.tsx) (dynamic Recharts loading on `/`)
- [web/src/app/movement-charts.tsx](../web/src/app/movement-charts.tsx) (replaced heavy chart dependency with lightweight inline SVG `MovementPreview` and `CoverageRing`)
- [web/src/app/stride-preview.tsx](../web/src/app/stride-preview.tsx) (`prefers-reduced-motion` playback gating)
- [web/src/app/layout.tsx](../web/src/app/layout.tsx) & [web/src/app/theme.tsx](../web/src/app/theme.tsx) (pre-paint theme inline script, `DM Sans Variable` & `Inter Variable` self-hosted fonts)
- [web/src/app/style.css](../web/src/app/style.css), [dashboard.css](../web/src/app/dashboard.css), [lab.css](../web/src/app/lab.css) (pruned unused keyframes/rules, reduced reveal animation delays)

## Key Architectural Optimizations

1. **Bundle Isolation Across Public & Clinical Routes:** Topic guides (`/documentation`, `/timed-up-and-go`), `/testing`, and initial workspace shell routes no longer bundle unused SVG/UI libraries or heavy chart code (`-33.4%` to `-33.5%` JS transfer bytes measured locally via Playwright).
2. **Inline SVG Mini-Charts on Landing Page:** `MovementPreview` and `CoverageRing` render purely as accessible inline SVGs instead of mounting full Recharts canvases inside landing cards, removing horizontal `Recharts` wrapper overflow (`351 px` at `1024 px` width) and `aria-hidden-focus` defects.
3. **Dynamic Splitting of Heavy Modules:** `MetricsChart` (`recharts`), `Capture`, `Report` (`recharts` + video player), and `Live` (`@mediapipe/tasks-vision`) load dynamically only when required.
4. **Reduced Motion & Hydration Hygiene:** Eliminated broad `suppressHydrationWarning` usage, synced client preference state cleanly via `useSyncExternalStore`, paused video autoplay on `prefers-reduced-motion: reduce`, and shortened blocking CSS entrance delays on workspace cards.

## Before-and-After Lab Measurements (Playwright Local Production Build)

> **Measurement scope:** Measured locally in headless Playwright Chromium (`next start` on `127.0.0.1:3100` against local demo API `127.0.0.1:8100`, `1440x900` desktop viewport). These are local lab timings rather than field real-user Core Web Vitals (CrUX) or Lighthouse runs.

| Route | Metric | Baseline (`baseline-prod`) | After Refactor (`after`) | Notes |
|---|---|---:|---:|---|
| `/` (warm load) | FCP / LCP | Cold `2,160 ms` / `0` | Warm `640 ms` / `640 ms` | Warm navigation well below `2,500 ms` LCP target |
| `/` | CLS | `0.0007` | `0.0007` (cold) / `0` (warm) | Well below `0.1` target |
| `/` | Overflow (`320–1920px`) | `351 px` at `1024px` | `0 px` across all 9 widths | Recharts wrapper overflow resolved |
| `/documentation` | JS Transfer / LCP | `450,369 B` / `336 ms` | `299,619 B` (`-33.5%`) / `144 ms` | Unneeded workspace/chart chunks excluded |
| `/timed-up-and-go` | JS Transfer / LCP | `450,860 B` / `140 ms` | `300,115 B` (`-33.4%`) / `48 ms` | Faster FCP (`48 ms`) & static rendering |
| `/testing` | JS Transfer / CLS | `450,860 B` / `0.0159` | `300,115 B` (`-33.4%`) / `0` | Improved CLS to `0` |
| `/workspace` | JS Transfer / LCP | `449,667 B` / `488 ms` | `298,917 B` (`-33.5%`) / `488 ms` | Dynamic tab splitting active |
| `/workspace#Live-Detection` | JS Transfer / LCP | `495,316 B` / `184 ms` | `474,456 B` / `172 ms` | MediaPipe loads inside capture tab only |

## Remaining Optimization Opportunities

- Offload browser MediaPipe landmark inference into a dedicated Web Worker / OffscreenCanvas where browser codecs allow, reducing main-thread frame scheduling contention during concurrent UI updates.
- Benchmark INP and hardware-accelerated WebGL pose latency on mid-tier clinician laptops and mobile devices.

## Related Documentation

- [System Architecture](ARCHITECTURE.md)
- [Testing & QA Report](TESTING.md)
- [Audit Ledger](AUDIT.md)
