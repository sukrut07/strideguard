# Performance measurements · 31 December 2026

## Local mobile Lighthouse

Chromium 161 on macOS arm64, production Next build on loopback. The pre-existing baseline was a single Lighthouse 13.9.1 run. Lighthouse CI 0.18.0 used Lighthouse 13.9.0 for the repeat measurements. The final column is the median of three runs. These small differences do not demonstrate a landing-page speedup.

| Metric | Earlier baseline | Concurrent workload | Final median | Goal |
| --- | ---: | ---: | ---: | ---: |
| Performance | 100 | 72 | 100 | ≥90 |
| Accessibility | 100 | 100 | 100 | ≥95 |
| Best practices | 100 | 100 | 100 | ≥95 |
| SEO | 100 | 100 | 100 | ≥95 |
| First contentful paint | 1,206 ms | 1,210 ms | 1,204 ms | — |
| Largest contentful paint | 1,281 ms | 1,285 ms | 1,204 ms | ≤2,500 ms |
| Cumulative layout shift | 0.00061 | 0 | 0.00061 | ≤0.1 |
| Total blocking time | 86 ms | 1,637 ms | 74 ms | — |
| Document server response | 5 ms | 6 ms | 3 ms | — |
| Transferred bytes | 656,428 | 656,381 | 656,390 | — |

The first CI assertion failed during overlapping profiling and browser workloads. Its benchmark index was 2,078 against 4,038–4,144 in the final series. Final performance scores were 94, 100 and 100. Blocking time varied from 73 to 297 ms. All final CI assertions passed. Keep the three-run configuration and investigate sustained contention on actual low-end devices.

## Network and interaction

CDP emulated a 390 × 844 touch viewport. 4G used 80 ms latency and 4 Mbps down. Slow 3G used 400 ms and 400 kbps down with 4× CPU throttling. Both offline fetch failures and successful online recovery were verified.

| Profile | TTFB ms | FCP ms | LCP ms | Transfer bytes | Main thread busy | JS heap MB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 4G cold | 81 | 276 | 276 | 534,185 | 8.5% | 6.66 |
| 4G warm | 80 | 132 | 200 | 26,736 | 12.2% | 11.41 |
| 3G cold | 401 | 1,812 | 1,812 | 586,391 | 4.9% | 6.74 |
| 3G warm | 1,739 | 2,024 | 2,480 | 25,836 | 15.7% | 11.36 |

The warm 3G navigation was slower despite cache hits. One observation cannot establish the cause. Encoded landing JavaScript totaled 319,677 bytes versus 319,673 in the earlier capture. Task duration divided by elapsed navigation time estimates main-thread occupancy. It excludes other processes and GPU work.

A separate Chromium run used the bundled web-vitals onINP observer and seven gallery taps per visit. Lab INP was 40 ms at normal speed and 48 ms at 4× CPU slowdown, below 200 ms. Field INP remains unknown. A temporary production profiling build wrapped the main content in React Profiler. Over ten seconds the idle dashboard had zero update commits and CPU camera view had 50 commits, totaling 11.5 ms of render work with a 0.6 ms maximum. The dashboard polling interval exceeds that window.

## Camera and API

The CPU camera probe rate went from 10.1 to 15.0 starts/s. The revised 60-second run counted 905 probe-to-draw events including startup. See [camera testing](CAMERA-TESTING.md) for limitations.

A four-thread FastAPI TestClient workload made 16 creates, 16 updates, 80 mixed reads and 16 persistence reads after clearing the store cache. All 128 returned success with no-store. Median latency was 10.89 ms, p95 was 24.46 ms and throughput was 316.9 requests/s. These are local in-process results on distinct fictional records. Hosted throughput and simultaneous writes to the same record remain unverified.
