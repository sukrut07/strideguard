# Production optimization pass

Baseline 37c414f already had deferred Three.js, a deferred metrics chart and report, dynamic MediaPipe loading, offscreen preview suspension and reduced-motion controls. ONNX Runtime remains a development dependency for offline optical parity. The hosted router bypasses the image optimizer. Five FAQ source PNGs total 5,833,199 bytes. Equivalent 720-pixel WebP files total 215,310 bytes and the 360-pixel set totals 91,166 bytes. The original sources remain available. The two sets are alternatives, and the totals are file sizes. See [actual page transfer](PERFORMANCE-BENCHMARKS.md).

The release path adds a static workspace skeleton, reduces route error disclosure, preloads hero linework, memoizes date series and removes the unused Inter package. The app still imports DM Sans. Dashboard refresh remains visibility-aware. The history ring bounds storage and skips trail construction outside Trails mode. The camera guard tolerates background frame suspension and late permission grants. Peer shutdown clears reconnection timers, streams and handlers.

The optional worker transfers one bitmap per inference and requests the next callback only after completion. The moving estimate of round-trip cost adjusts the cadence under load. Every 30 frames the input-width cap may switch between 640 and 960 pixels. The original stream dimensions remain intact. OffscreenCanvas supports runtime probing. Visible skeleton drawing stays on the main thread to preserve labels, hit-testing and overlay controls. No measurement demonstrated a benefit from transferring that canvas.

See [flags and limitations](FEATURE-IMPLEMENTATION.md) and [offline model comparison](ML-EVALUATION.md). No experimental output enters normative assessment logic.

---

# Optimization record

V1 applied a fivefold positive weight and a fixed 0.5 threshold to isolated poses. Replaying the old weights recovered the saved confusion matrix. Of 907 false positives, 480 were twists, 287 pull ups, 104 push ups and 36 jumping jacks. These patterns support testing temporal context. The contributions of class weighting and threshold choice are not independently established.

A preliminary 32-observation experiment ([archived results](window32.json)) reached 62.4% test F1 with alphabetical activity playback but flagged 4,092 external negatives. This result was known before the longer window experiment. The two experiments also differ in split and features.

## Selection and error analysis

Seed 17, Adam at 0.002, batches of 128, L2 alpha 0.01, standardized Gaussian feature noise σ 0.035 and 20% ankle-group masking during MLP fitting. Compare positive weights 1 and 3. Retain lowest validation log loss with patience 10 and cap 60. Both ran 11 epochs. The unweighted network selected epoch 1. Its training loss fell from 0.163 to 0.004 while validation loss rose from 0.180 to 0.470. Choose the MLP and operating point by validation F1 only. No threshold search on test rows.

Single-frame Extra Trees reached 66.5% validation F1, temporal logistic regression 78.4%, random forest 88.6%, temporal Extra Trees 89.1%, histogram boosting 83.8% and the exported MLP 87.8%. The existing browser runtime supports dense networks. The best tree is a challenger for future export. Validation permutation importance at the estimator default threshold ranked hip–knee correlation and change in their difference highest. This is descriptive for correlated features.

The selected network scored 97.2% training, 87.8% validation and 70.3% source-order test F1. Alphabetical playback gives 78.2% and resetting at each known activity gives 79.2%. Those alternative protocols use label information to organize playback and cannot represent deployment. Of 253 false matches, 251 are Russian twists. External errors include 49 curls and five presses. Inspect [evaluation](evaluation.json) for confusion, ROC, precision–recall, calibration bins, validation threshold sweep, feature correlations and importance. [Training](training.json) records paired training and validation losses and synthetic parity probes.

Node measures four warm passes after one warm-up, with both sides replaying the same inputs for tracker timing. Cold timing includes predictor construction and the first call only. These tests exclude model loading, pose estimation, video, projection and rendering. The browser smoke test verifies numerical equivalence and virtual camera integration only.

## Release decision

Keep research-only. Precision, recall, F1, specificity, accuracy and balanced accuracy fail targets. External negative rate and warm p95 pass. Next freeze a new participant-disjoint test set and collect twist and chair-transition negatives separately for development. Verify file timing, pose mapping and recording boundaries before attempting sequence networks, grouped tuning, calibration or bootstrap intervals. Measure live rejection and cycle errors against independently annotated clips before considering release.
