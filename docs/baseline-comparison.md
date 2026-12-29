# Same 6,208 held-out rows

| Metric | v1 | v2 |
|---|---:|---:|
| Precision | 40.45% | 72.85% |
| Recall | 61.60% | 67.90% |
| F1 | 48.83% | 70.29% |
| Specificity | 82.58% | 95.14% |
| Accuracy | 79.20% | 90.75% |
| Balanced accuracy | 72.09% | 81.52% |
| External matches | 1,068 / 30,612 | 54 / 30,612 |

| Actual | v1 other | v1 squat | v2 other | v2 squat |
|---|---:|---:|---:|---:|
| Other | 4,301 | 907 | 4,955 | 253 |
| Squat | 384 | 616 | 321 | 679 |

Source-order replay reduced false positives by 72.1% and misses by 16.4%. This is exploratory. The original test set had been seen during development. Different missing-ankle handling also affects the external comparison. The v1 three-input timing and v2 per-call distribution are not directly comparable.

See the [optical study](research-report.md) for the separate same-participant-split comparison of frame and temporal classifiers. Those windows are not the rows in this table.
