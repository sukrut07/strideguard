# Optical squat recognition experiment

**Research only.** This estimates whether a window came from a squat recording. It does not count reps, recognize individual phases, evaluate form or establish safety. No output goes to patient scoring or reports. The existing webcam workflow still uses v2. The new model requires calibrated 3D markers. Its scores cannot be assigned to monocular MediaPipe.

## Reproduction

Use Python 3.11 and Node 24 in the repository's existing environment. Allow at least 3 GiB free for downloads, cache and checkpoints, plus dependencies. Run from the root in a visible terminal. The full run uses two CPU threads for the neural models and one for XGBoost. The tested M4 has 16 GiB and MPS available. CPU was chosen for small batches and reproducibility. No MPS speedup is claimed.

```sh
uv pip install -r backend/ml/research.txt
npm ci --prefix web
(cd web && npx playwright install chromium)
./scripts/research.sh --profile research --live
.venv/bin/python -m pytest -q
node web/tests/network.mjs
node web/tests/optical.mjs
```

Quick, standard and research profiles run 8, 18 and 26 trials respectively. Use lowercase names. The unbuffered output is logged in data/lab/logs. Omit --live to omit the trial bar. Use --resume to reuse a completed matching run. A normal invocation reuses verified downloads, feature cache and epoch checkpoints and refits classical models. Start a clean independent run in a separate worktree. Only reuse local checkpoints you trust. If both historical inputs are present, the launcher reproduces v1 on first use. Run ./scripts/research.sh prepare to explicitly repeat it after reviewing the [original data terms](dataset-card.md). No historical inputs are required for the new experiment.

The run directory under data/lab is named by the first 14 characters of the fingerprint in [evaluation.json](mocap/evaluation.json). It includes hard.npz, audit.json, classifier.onnx, normalization.json, browser.json, probes.json, plots and study.json. Trial folders are zero-based. Run `(cd web && node tests/mocap.mjs ../data/lab/7325010bd099c8)` for this local Chromium run. Substitute the new run path if code or data changed. Only the selected export and aggregate reports are versioned. Source archives, individual poses, probes, logs and intermediate checkpoints are ignored.

## Method

See [audit](dataset-audit.md) and [source register](dataset-sources.md). Standardize using training windows only. Each frame has 30 pelvis-relative coordinates rotated to the lateral hip axis and scaled by estimated leg length, 23 spatial features and 13 temporal features. Spatial features include bilateral knee, hip and ankle angles, angular asymmetry, relative heights, offsets, stance and trunk alignment. Derivatives include angular velocity, acceleration and vertical pelvic speed. These optical marker proxies are not clinical joint measurements.

The 26-trial deterministic grid used seed 17. Optimize validation F1 subject to validation recall ≥85%. Each model gets a separate validation threshold. Use the first maximum on ties. Test labels never enter fitting or threshold selection. Hard negatives were identified only by the initial training-pool logistic classifier. Positive weight 4, mined negatives 2, others 1. Neural runs used AdamW at 0.002, batch 128, weight decay 0.001, dropout 0.15, gradient clipping at 1, plateau decay and patience 10 on unweighted validation log loss. All four runs retained epoch 1 and stopped after 11. This is evidence of overfitting, especially with six training participants. No optimization used external labels. The second run repeated the same selection and confusion matrices after fixing the browser input binding.

| Candidate | Validation F1 |
|---|---:|
| Single-frame spatial logistic | 51.99% |
| Single-frame Extra Trees, normalized coordinates | 62.51% |
| Single-frame Extra Trees, spatial features | 60.39% |
| 64-sample Extra Trees, coordinates | 80.89% |
| 64-sample Extra Trees, engineered | 75.76% |
| 64-sample Extra Trees, combined | **82.68%** |
| Best XGBoost, 64 samples and depth 5 | 80.73% |
| Residual MLP | 69.43% |
| Temporal CNN | 67.40% |
| CNN with feature jitter and one-step lag | 66.45% |
| GRU | 51.09% |

The augmented CNN lost 0.95 percentage points in this single-seed comparison. It used training-only standardized feature noise and occasional one-step temporal shifts. Read [all trials and epochs](mocap/study.json), [plots](mocap/results.png) and [importance](mocap/importance.png). Impurity importances are descriptive for correlated inputs.

## Frozen result

Trial 6 used Extra Trees, 48 trees, depth 10, 64 samples at 25 Hz and threshold 0.4508767772. Concatenate the last sample, mean, population standard deviation, range and last minus first across the 66 standardized features. The ONNX input has 330 values. The [JS adapter](../web/src/components/pose/optical.mjs) takes exactly 64 encoded frames and the [scaler](mocap/normalization.json) with the [model](mocap/classifier.onnx). Feed windows from one uninterrupted run. The Python evaluator left-pads short windows before the JS input boundary.

| Metric | Internal test | External test |
|---|---:|---:|
| Single-frame logistic F1 | 42.44% | 7.25% |
| Selected F1 | 84.43% | 85.80% |
| Precision | 73.30% | 97.74% |
| Recall | 99.54% | 76.46% |
| Specificity | 95.32% | 99.47% |
| Accuracy | 95.80% | 94.16% |
| Balanced accuracy | 97.43% | 87.96% |
| ROC-AUC | 0.9976 | 0.9869 |
| PR-AUC | 0.9831 | 0.9709 |
| MCC | 0.8335 | 0.8317 |
| Ten-bin calibration error | 0.0886 | 0.1827 |
| Subject bootstrap F1 interval | 71.56–99.16% | 76.45–93.12% |

Rows are actual other and squat, columns predicted other and squat. Internal baseline [[2371,985],[51,382]] became [[3199,157],[2,431]]. External baseline [[30757,1102],[9164,401]] became [[31690,169],[2252,7313]]. The legacy 48.83% and 70.29% F1 values use a different dataset, sensor and evaluation unit. Only paired rows in the table compare like inputs.

The 95% percentile intervals use 2,000 whole-subject resamples. Two internal subjects are insufficient for a reliable population interval. Coverage is 100% on constructed windows with zero model abstentions. Missing-data exclusions are separate. Calibration is weak and no clinical interpretation is justified. All 157 internal false matches were chair transitions. Jumping jacks account for 164 of 169 external false matches. The 2,252 external misses warrant another independently collected study before changing the threshold.

The 440,572-byte ONNX export passed Chromium WASM on 96 validation vectors. The separate Node test checks the window aggregation on the same 96 windows. Maximum absolute probability difference was under 0.0000001. [Timing](mocap/browser.json) measures five warm passes following one warm-up. Median 15 µs, P95 25 µs and P99 135 µs. This includes the WASM call and excludes sensor acquisition, feature calculation, tensor construction and rendering. The 100 µs gate applies to P95 only.

Internal precision, F1 and specificity failed. External recall, F1, accuracy and balanced accuracy failed. External FPR was 0.53%. Keep the release blocked. Future work should prioritize new people, chair and jumping-jack recordings, fully annotated repetitions, synchronized camera and marker measurements, grouped cross-validation and calibration on fresh development data. No rep count, phase accuracy, live camera latency or clinical claim can be inferred. No general video/Parquet importer, quantized model or GPU benchmark is included.
