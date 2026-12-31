# Optical window study

Run `.venv/bin/python -m backend.ml.temporal` using the [licensed optical cache](dataset-sources.md) and research dependencies. Seed 17, two CPU threads, eight epochs, 16 samples at 25 Hz, stride six, bilateral knee, hip and ankle angles. Squat label versus other activities, irrespective of form. Same UI-PRMD Vicon participants 1–6 for training, 7–8 for validation, 9–10 for test. The independent Zenodo set is external only. Reject split overlap by source-qualified participant, filename and recording hash. Cross-study identity linkage is unavailable.

Standardize on training, reject peak absolute z above training percentile 99.5, weight positives by square root of negative/positive ratio and double training false-positive weights after epoch four. Fit logistic calibration and select F1 threshold with recall floor 0.85 on accepted validation windows. Reusing validation for both may be optimistic. Rejection screens extremes only. Scores below are conditional on acceptance. Latency is mean warm batch-one forward time over 500 calls, excluding preprocessing.

|Set and architecture|Threshold|TN FP FN TP|Precision|Recall|F1|Specificity|Coverage|Brier|µs|
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|
|Test MLP|.1243|2073 1267 73 360|.2213|.8314|.3495|.6207|.9958|.0967|10.32|
|Test TCN|.0868|1666 1674 22 411|.1971|.9492|.3264|.4988|.9958|.0855|42.69|
|Test GRU|.1149|1512 1828 10 423|.1879|.9769|.3152|.4527|.9958|.0900|72.25|
|External MLP|.1243|27373 1567 1934 7631|.8296|.7978|.8134|.9459|.9295|.1202|10.32|
|External TCN|.0868|24455 4485 1486 8079|.6430|.8446|.7302|.8450|.9295|.1581|42.69|
|External GRU|.1149|20728 8212 1326 8239|.5008|.8614|.6334|.7162|.9295|.1766|72.25|

Test chair false positives were 251, 407 and 406 of 486 respectively. Rotation yielded 387, 390 and 421 of 439. The script prints predicted positives, accepted and total by exercise. Highly overlapping windows and only two test participants limit interpretation. No verified repetition boundaries or subgroup labels are available for count error or demographic comparisons. The MLP uses the existing hidden widths with a new optical input. The [webcam baseline](model-card.md) lacks participant IDs and cannot enter this comparison. No candidate exported or promoted.

## Display smoothing

Run `.venv/bin/python -m backend.ml.filter_study | node web/tests/filter-study.mjs --study`. Across 47,200 validation knee-height samples in body-relative coordinates, RMS second differences were .002195 raw, .001812 exponential, .002046 One Euro and .001769 scalar Kalman. Each filtered trace minimized squared error against the raw signal at 80 ms delay on a 0–320 ms grid in 40 ms steps. This proxy includes actual motion. It cannot establish sensor noise, absolute accuracy or webcam robustness. Missing values reset state. No interpolation.
