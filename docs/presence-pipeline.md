# Research Camera Presence, Posture, Gait & Anomaly Pipeline

> **Research-only isolation notice:** All components under [`backend/ml/presence/`](../backend/ml/presence/__init__.py) are experimental research tools strictly separated from StrideGuard clinical assessments, timed TUG results (`backend/biomechanics/tug.py`), and clinician review decisions (`backend/mobility.py`). Outputs enforce `clinical_isolated: true` and must never populate patient records or diagnose medical conditions. See [Clinical Limitations](CLINICAL-LIMITATIONS.md).

## Purpose and Target Geometry

This module defines an orthogonal 5-axis representation designed for **eye-level or tripod cameras** running on browser, desktop CPU/GPU, or lightweight ONNX/MediaPipe runtimes:

1. **Liveness (`liveness`)**: separates live humans from printed posters, mannequins, screen replays, and rigid cutouts using non-rigid pelvis-centered articulation entropy and optional depth non-planarity, while protecting fallen motionless bodies from false suppression.
2. **Posture Profile (`posture_profile`)**: measures coronal shoulder-hip divergence, sagittal forward stoop, forward head angle, lateral trunk tilt, and crouched knee flexion with a carrying-bag load guard.
3. **Gait Profile (`gait_profile`)**: quantifies bilateral stance/swing timing, stride ratio, mid-swing ankle clearance, arm-swing symmetry, and freezing-of-gait velocity drops, suppressed whenever lower-body landmark coverage falls below 60%.
4. **Action State (`action_state`) & Risk Tier (`risk_tier`)**: separates acute downward hip drops, post-impact horizontal immobility, erratic upper-limb 3rd-derivative jerk bursts, and close-proximity lunges from baseline walking or orthopedic asymmetry.

**Bias & safety invariant:** Postural deviations and gait impairments (`forward_stooped`, `lateral_tilt`, `shoulder_asymmetric`, `limping_asymmetric`, `shuffling_short_stride`, `freezing_pause`) without an acute fall or erratic/aggressive kinematics map exclusively to `NONE`, `INFO_ERGONOMIC`, or `ASSISTIVE_CHECK` — never `HIGH_VERIFY` or `CRITICAL_ALERT`. Zero demographic labels (`age`, `sex`, `gender`, `race`) are inferred or permitted in schema records.

## Architecture Overview

```mermaid
flowchart LR
  Cam["Eye-Level / Tripod RGB Frame"] --> S1["Stage 1: YOLO26-Pose + ByteTrack (+ optional YOLO26-depth)"]
  S1 --> S2["Stage 2: ROI -> MediaPipe 33 / Halpe-26 Harmonizer"]
  S2 --> S3A["Stage 3A: biomechanics.py Sliding Buffers (1s / 3s / 5s)"]
  S3A --> Gate{"Acute High-Jerk or Ambiguous Interaction?"}
  Gate -->|No| Out["5 Orthogonal Axes + Risk Tier (NONE / INFO / ASSISTIVE / CRITICAL)"]
  Gate -->|Yes| S3B["Stage 3B: VideoMAE / RGBPoseConv3D Clip Verifier"]
  S3B --> Out
  Out -. "Isolated Research Boundary (never clinical TUG)" .-> Clin["Clinical /workspace & backend/biomechanics/tug.py (separate)"]
```

## Deliverable 1 — Unified Dataset Schema

- Schema specification: [`schema.json`](../backend/ml/presence/schema.json) (`https://json-schema.org/draft/2020-12/schema`)
- Validator & safety invariants: [`schema.py`](../backend/ml/presence/schema.py) (`validate_annotation`, `load_sample_annotations`)
- Anonymized synthetic sample set (8 records across all profiles): [`sample_annotations.jsonl`](../backend/ml/presence/sample_annotations.jsonl)

Every record requires `clinical_isolated: true`, a pseudonymous SHA-256 `subject_hash`, explicit `dataset_license_tier`, `camera_view`, normalized `bbox`, canonical `keypoints_33`, `biomechanical_features`, `sensor_context`, and the 5 orthogonal `targets` (`liveness`, `posture_profile`, `gait_profile`, `action_state`, `risk_tier`).

## Deliverable 2 — Dataset Harmonization & Keypoint Mapping Matrix

Implemented in [`keypoints.py`](../backend/ml/presence/keypoints.py) (`harmonize_sequence`, `DATASET_CATALOG`).

### Skeleton Alignment Table (Target: MediaPipe-33)

| MP-33 Idx | Canonical Name | COCO-17 | Halpe-26 | NTU-25 | SMPL-24 |
|---|---|---|---|---|---|
| 0 | `nose` | 0: nose | 0: nose | 3: Head (0.85x) | 15: Head (0.85x) |
| 2 | `left_eye` | 1: left_eye | 1: left_eye | — | — |
| 5 | `right_eye` | 2: right_eye | 2: right_eye | — | — |
| 7 | `left_ear` | 3: left_ear | 3: left_ear | — | — |
| 8 | `right_ear` | 4: right_ear | 4: right_ear | — | — |
| 11 | `left_shoulder` | 5: left_shoulder | 5: left_shoulder | 4: ShoulderLeft | 16: L_Shoulder |
| 12 | `right_shoulder` | 6: right_shoulder | 6: right_shoulder | 8: ShoulderRight | 17: R_Shoulder |
| 13 | `left_elbow` | 7: left_elbow | 7: left_elbow | 5: ElbowLeft | 18: L_Elbow |
| 14 | `right_elbow` | 8: right_elbow | 8: right_elbow | 9: ElbowRight | 19: R_Elbow |
| 15 | `left_wrist` | 9: left_wrist | 9: left_wrist | 6: WristLeft | 20: L_Wrist |
| 16 | `right_wrist` | 10: right_wrist | 10: right_wrist | 10: WristRight | 21: R_Wrist |
| 19 | `left_index` | — | — | 21: HandTipLeft (0.90x) | 22: L_Hand (0.85x) |
| 20 | `right_index` | — | — | 23: HandTipRight (0.90x) | 23: R_Hand (0.85x) |
| 21 | `left_thumb` | — | — | 22: ThumbLeft (0.90x) | — |
| 22 | `right_thumb` | — | — | 24: ThumbRight (0.90x) | — |
| 23 | `left_hip` | 11: left_hip | 11: left_hip | 12: HipLeft | 1: L_Hip |
| 24 | `right_hip` | 12: right_hip | 12: right_hip | 16: HipRight | 2: R_Hip |
| 25 | `left_knee` | 13: left_knee | 13: left_knee | 13: KneeLeft | 4: L_Knee |
| 26 | `right_knee` | 14: right_knee | 14: right_knee | 17: KneeRight | 5: R_Knee |
| 27 | `left_ankle` | 15: left_ankle | 15: left_ankle | 14: AnkleLeft | 7: L_Ankle |
| 28 | `right_ankle` | 16: right_ankle | 16: right_ankle | 18: AnkleRight | 8: R_Ankle |
| 29 | `left_heel` | — | 24: left_heel | — | — |
| 30 | `right_heel` | — | 25: right_heel | — | — |
| 31 | `left_foot_index` | — | 20: left_big_toe | 15: FootLeft (0.90x) | 10: L_Foot (0.90x) |
| 32 | `right_foot_index` | — | 21: right_big_toe | 19: FootRight (0.90x) | 11: R_Foot (0.90x) |

**Harmonization safeguards:**
- `coordinate_system="world_y_up"` negates Y for world-space 3D sources (`SMPL-24`, `NTU-25`) to align with top-left image conventions (`+Y` down).
- `resample_canonical_sequence` aligns streams from disparate frame rates (`25 fps`, `30 fps`, `60 fps`) onto a canonical cadence per contiguous observed run without bridging missing gaps.
- Unmapped landmarks retain `NaN` coordinates and `visibility = 0.0` (`observed_mask = False`).
- Only interior gaps `<= 0.4 s` are linearly interpolated (`interpolated_mask = True`); leading, trailing, and longer occlusions remain `NaN` to avoid hallucinating gait or posture measurements.

### Dataset License Governance & Negative-Liveness / Domain Randomization Plan

External sources remain strictly outside clinical models per [`dataset-sources.md`](dataset-sources.md) and `AGENTS.md`:

- **Gait & Posture benchmarks (noncommercial / academic agreement):** GAVD (YouTube clips fetched separately), CARE-PD (`CC BY-NC 4.0`), Scoliosis1K (academic agreement), PhysioNet Multi-Gait Posture, OpenGait (academic-only models).
- **Fall & Surveillance Anomaly benchmarks:** UP-Fall 3D Skeletons (CSV MediaPipe-33), UR Fall (`CC BY-NC-SA 4.0`), UCF-Crime, ShanghaiTech Campus, Ano-AAD, NTU RGB+D 120 (ROSE Lab agreement).
- **Negative-liveness collection plan:** Printed upright posters (static + handheld pan/zoom), retail mannequins, mobile/TV screen replays, and partially occluded torso props logged with `liveness.is_live = false` and explicit `artifact_type`.
- **Domain randomization augmentations:** Tripod camera roll (`±8°`), synthetic camera pitch (`eye_level` to `elevated_overview`), unilateral bag/clipboard load simulation (`elbow flexion + stationary wrist hold`), synthetic lower-leg crop/occlusion masks, frame-rate jitter (`15–30 fps`), and low-luminance noise.

## Deliverable 3 — Vectorized Biomechanics & Thresholds

Implemented in [`biomechanics.py`](../backend/ml/presence/biomechanics.py) (`extract_window_features`, `classify_axes`, `compute_multi_person_proximity`). Coordinates are centered at `mid_hip` and scaled by the 75th-percentile valid `torso_len = norm(mid_shoulder - mid_hip)`:

| Metric | Feature Key | Default Threshold / Rule | Confidence / Context Guard |
|---|---|---|---|
| Liveness score | `liveness_score` | `< 0.45` suppresses tracking (`NONE`) | Rigid pan/zoom rejected via pelvis-centered `rigidity_residual < 0.0018`; 3D collapsed fall bodies stay `is_live = true` |
| Shoulder-hip divergence | `shoulder_hip_divergence_deg` | `>= 6.0°` (`shoulder_asymmetric`) | Raised to `>= 10.5°` when unilateral carrying-bag elbow flexion (`delta > 0.18`, `elbow_asym > 20°`) is present; suppressed on narrow 2D profile views |
| Sagittal / lateral lean | `sagittal_trunk_lean_deg`, `lateral_trunk_lean_deg`, `forward_head_angle_deg` | Forward `>= 16.0°` or head `>= 20.0°` (`forward_stooped`); lateral `>= 10.0°` | Non-acute `INFO_ERGONOMIC` tier only |
| Stance / stride asymmetry | `stance_ratio_lr`, `stance_pct_l/r`, `stride_length_ratio` | Stance `>= 65%` or ratio `>= 1.15` (`limping_asymmetric`) | Computed only when ankle visibility `>= 60%` and `>= 2` bilateral bouts of `>= 0.08 torso` displacement exist |
| Mid-swing foot clearance | `mid_swing_clearance` | `< 0.065 torso` at cadence `>= 60 spm` (`shuffling_short_stride`) | Suppresses & returns `None` when lower legs are occluded |
| Freezing of gait | `freezing_duration_s` | `>= 0.8 s` pelvis stall (`<= 0.08 torso/s`) mid-walk | Triggers `ASSISTIVE_CHECK` (`freezing_pause`) |
| Acute fall & immobility | `hip_drop_velocity`, `max_trunk_lean_deg`, `post_impact_immobility_s` | Drop `<= -1.35 torso/s` or horizontal (`lean >= 48°` & `H/W <= 0.85`); immobile `>= 10.0 s` | Maps to `CRITICAL_ALERT` |
| Erratic jerk & closure | `peak_joint_jerk`, `compute_multi_person_proximity` | Smoothed 3rd derivative `>= 220 torso/s^3` (+ closure `>= 1.2 torso/s` within `<= 0.85 torso`) | Maps to `HIGH_VERIFY` and sets `trigger_stage3b = true` |

## Deliverable 4 — Anti-Bias & Subject-Disjoint Evaluation Matrix

Implemented in [`evaluate.py`](../backend/ml/presence/evaluate.py) (`verify_subject_disjoint_splits`, `generate_loso_folds`, `evaluate_predictions`, `subgroup_false_positive_matrix`, `benchmark_latency`).

- **Split isolation:** `verify_subject_disjoint_splits` rejects any `subject_hash` or `recording_id` overlap across `train`, `validation`, and `test`.
- **Probability calibration & constrained thresholds:** `fit_temperature_scaler` and `select_constrained_threshold` calibrate out-of-fold validation scores and optimize F1 under explicit `min_specificity` and `min_recall` gates without peeking at `test` or `external` splits.
- **Metrics:** Pure-NumPy per-axis Precision, Recall, Specificity, Macro-F1, Balanced Accuracy, Confusion Matrix, exact trapezoidal AUROC/AUPRC, Expected Calibration Error (ECE), Brier score, camera-view accuracy, and CPU per-window latency.
- **Hard-negative subgroup gates:** Specifically measures `false_acute_threat_rate` on `postural_asymmetry_or_stoop`, `gait_impairment_or_freezing`, and `baseline_live`; `false_shoulder_asym_rate` on `carrying_load`; and `false_live_spoof_rate` on `non_live_spoof`.

> **Validation status caveat:** Synthetic trajectory checks in [`test_presence_biomechanics.py`](../backend/tests/test_presence_biomechanics.py) verify mathematical parity, invariances, gap bounds, and zero false escalations on constructed fixtures. Real-world empirical generalization across GAVD, CARE-PD, Scoliosis1K, UP-Fall, and UCF-Crime remains blocked on obtaining dataset access agreements and multi-site benchmark runs.

## Deliverable 5 — End-to-End Inference Pseudocode

```python
# Research inference loop (CPU / ONNX / MediaPipe; isolated from clinical records)
track_buffers = {}  # track_id -> deque of (timestamp, canonical_33_frame, bbox)

for frame_ts, rgb_frame in camera_stream:
    detections = stage1_yolo26_pose_track(rgb_frame)  # ByteTrack IDs + 17 kpts + bbox
    # Optional depth check: depth_map = stage1_yolo26_depth(rgb_frame)

    frame_canon = {}
    for det in detections:
        crop = crop_roi(rgb_frame, det.bbox)
        mp33 = stage2_mediapipe_pose_landmarker(crop)  # or Halpe-26 -> harmonize_sequence
        seq_buf = track_buffers[det.track_id].append(frame_ts, mp33, det.bbox)
        frame_canon[det.track_id] = seq_buf

    for track_id, buf in frame_canon.items():
        if buf.duration_s < 1.5:
            continue
        feats = extract_window_features(buf.keypoints, buf.timestamps, bboxes=buf.bboxes)
        prox = min_proximity_to_neighbors(track_id, frame_canon, buf.timestamps)
        out = classify_axes(feats, proximity=prox)

        if not out["liveness"]["is_live"]:
            continue  # Suppress non-live spoof / static cutout tracking

        if out["trigger_stage3b"]:
            clip_rgb = ring_buffer.get_last_frames(num_frames=16)
            logit = stage3b_videomae_or_posec3d(clip_rgb, buf.keypoints[-16:])
            out = classify_axes(feats, proximity=prox, stage3b_anomaly_logit=logit)

        emit_research_telemetry(track_id, out, clinical_isolated=True)
```

## Verification Instructions

```sh
.venv/bin/ruff check backend
.venv/bin/pytest -v backend/tests/test_presence_biomechanics.py
node scripts/validate-docs.mjs
```

## Related Documentation

- [Documentation Index](README.md)
- [Clinical Limitations & Intended Use](CLINICAL-LIMITATIONS.md)
- [Source Screening Register](dataset-sources.md)
- [Squat MLP Model Card](model-card.md)
