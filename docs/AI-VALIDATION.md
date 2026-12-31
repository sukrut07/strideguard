# Movement validation · 31 December 2026

## What the test measures

Run `node tests/movement-ground-truth.mjs` from web. The 64 hand-constructed sequences feed the counter at 20 Hz with projected angles, arm signals, seated lifts and hip positions. Positive means at least one complete intended cycle. All 21 positives contain two cycles. The 43 negatives include a deliberately ambiguous sit and return. These labels describe scripted inputs. They provide no estimate of clinical or video classification accuracy.

| Intended movement | Detected | No detection |
| --- | ---: | ---: |
| Present | 21 | 0 |
| Absent | 1 | 42 |

| Statistic | Observed |
| --- | ---: |
| Accuracy | 63/64 = 98.44% |
| Precision | 21/22 = 95.45% |
| Recall | 21/21 = 100% |
| F1 | 42/43 = 97.67% |
| Specificity | 42/43 = 97.67% |
| False-positive rate | 1/43 = 2.33% |
| False-negative rate | 0/21 = 0% |
| Total absolute repetition error | 1 over 64 traces |
| Mean absolute counting error | 0.015625 repetitions per trace |
| Counter sample acceptance | 3,386/3,662 = 92.46% |

The only false positive was a sit and stand supplied with the same features as a knee bend. A chair cannot be inferred from those signals. Keep operator confirmation and the warning in the knee-bend instructions. The test prints this confound separately from its hard assertions. It is counted as a failed evaluation in the QA ledger.

The remaining cases covered stillness, interrupted and incomplete returns, different speeds, multiple people, missing measurements, wrong side, a walking proxy, asymmetric extension and translated hips. Arm and leg sides, chair rises and knee bends were exercised. Missing hip baseline and nonfinite signals were also checked.

## Model parity and limitations

The JavaScript predictor matched the stored Python references on 98 probes within the existing absolute tolerance of 1e-10. ONNX inference and invalid feature checks passed. The browser clinical demo substitutes synthetic landmarks in a temporary build. The real CPU camera benchmark uses browser-generated video. Neither is a paired Python and browser video inference comparison.

Participant-level generalization, walking classification, actual sitting versus squatting, varied clothing, height, body proportions, viewpoint changes, measured landmark jitter, video tracking coverage and end-to-end motion latency remain unverified. No demographic labels, model changes or medical performance claims were introduced. Research preview outputs remain outside clinical decisions.
