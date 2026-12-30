# StrideGuard v2

Research similarity to exercise labels only. This model cannot diagnose, assess safety, evaluate form or recommend care. It has no validated patient, demographic, camera or device coverage.

## Inference

Use up to 96 observations, padding missing history with the first row. The 24 features in order are five current angles, five means, five ranges and five mean absolute changes in shoulder, elbow, hip, knee, ankle order. Append absolute hip–knee difference, range of signed difference, mean absolute change of signed difference and centered hip–knee correlation with one square degree added to each variance. Changes are per observation, not velocities. Standardize using training means and standard deviations. A 48/24 ReLU MLP produces one sigmoid score. The score is uncalibrated. Use 0.5612562 for offline comparison.

The browser computes unrounded pixel-aspect-corrected 2D angles, requires full visibility status and checks each joint and its neighbors at visibility ≥0.55. A missing side, invalid input or gap over 500 ms resets history. A knee disagreement over 30° resets the phase. The bilateral minimum score is exponentially smoothed with weight 0.25 and a 0.1 hysteresis gap. The experimental sequence requires standing ≥160°, descent below 145°, bottom below 105° with a match, ascent above 120° and return to standing with a match. Minimum phase time is 120 ms. These engineering heuristics can confuse sitting with squats and miss fast movement. The right side was never represented in training.

Offline evaluation scores every row, including warm-up, with 100% coverage and zero rejection. Live coverage, cycle error, camera-motion robustness and end-to-end latency remain unmeasured. At 15 observations per second a full window takes 6.4 seconds. Live scores are isolated from assessments.

## Separate optical marker experiment

The [optical research report](research-report.md) documents a separate Extra Trees model, inputs, grouped evaluation and failed targets. The v2 camera model above remains unchanged.

## Experimental presence, posture, gait & anomaly pipeline

The [presence pipeline specification](presence-pipeline.md) documents an isolated 5-axis biomechanics and dataset-harmonization module under `backend/ml/presence/`, verified solely on synthetic kinematics and isolated from clinical scoring.
