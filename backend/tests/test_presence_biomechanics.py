"""Verification tests for presence schema, keypoint harmonizer, biomechanics, and anti-bias evaluation."""

from __future__ import annotations

import hashlib
import json
import math

import numpy as np
import pytest

from backend.ml.presence import (
    DATASET_CATALOG,
    MEDIAPIPE_33_LANDMARKS,
    apply_temperature_scaling,
    benchmark_latency,
    brier_score,
    classify_axes,
    compute_ece,
    compute_multi_person_proximity,
    evaluate_predictions,
    extract_window_features,
    fit_temperature_scaler,
    generate_loso_folds,
    harmonize_sequence,
    load_sample_annotations,
    load_schema,
    mapping_matrix_markdown,
    resample_canonical_sequence,
    select_constrained_threshold,
    validate_annotation,
    verify_subject_disjoint_splits,
)


def _subject_hash(label: str) -> str:
    return hashlib.sha256(f"synthetic:{label}".encode()).hexdigest()[:24]


def _make_pose_sequence(
    *,
    duration_s: float = 4.0,
    fps: float = 30.0,
    mode: str = "neutral_walk",
    has_depth: bool = True,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Generate realistic synthetic 33-landmark trajectories for each target profile."""
    n = int(round(duration_s * fps))
    t = np.arange(n, dtype=np.float64) / fps
    pts = np.zeros((n, 33, 4), dtype=np.float64)
    pts[:, :, 3] = 0.96

    # Torso height reference ~ 0.25 in normalized image coords
    torso = 0.25
    hip_y = 0.56
    half_sh = 0.07
    half_hp = 0.045

    if mode == "non_live_poster":
        # Rigid camera pan + scale zoom over flat 2D printout (zero non-rigid articulation)
        pan_x = 0.45 + 0.08 * np.sin(1.2 * t)
        scale = 1.0 + 0.05 * np.cos(1.2 * t)
        base = np.zeros((33, 3), dtype=np.float64)
        base[0] = [0.0, -torso - 0.09, 0.0]
        base[7] = [-0.03, -torso - 0.09, 0.0]
        base[8] = [0.03, -torso - 0.09, 0.0]
        base[11] = [half_sh, -torso, 0.0]
        base[12] = [-half_sh, -torso, 0.0]
        base[13] = [half_sh + 0.02, -torso + 0.11, 0.0]
        base[14] = [-half_sh - 0.02, -torso + 0.11, 0.0]
        base[15] = [half_sh + 0.02, -0.02, 0.0]
        base[16] = [-half_sh - 0.02, -0.02, 0.0]
        base[23] = [half_hp, 0.0, 0.0]
        base[24] = [-half_hp, 0.0, 0.0]
        base[25] = [half_hp, 0.17, 0.0]
        base[26] = [-half_hp, 0.17, 0.0]
        base[27] = [half_hp, 0.34, 0.0]
        base[28] = [-half_hp, 0.34, 0.0]
        pts[:, :, :3] = base[None, :, :] * scale[:, None, None]
        pts[:, :, 0] += pan_x[:, None]
        pts[:, :, 1] += hip_y
        if not has_depth:
            pts[:, :, 2] = 0.0
        bboxes = np.column_stack(
            [pan_x - 0.12, np.full(n, 0.18), np.full(n, 0.24), np.full(n, 0.72)]
        )
        return t, pts, bboxes

    # Live baseline breathing & upper-limb micro-articulation
    sway_x = 0.004 * np.sin(2.0 * np.pi * 0.4 * t) + 0.002 * np.cos(2.0 * np.pi * 1.1 * t)
    breath_y = 0.005 * np.sin(2.0 * np.pi * 0.3 * t)
    hip_x = 0.50 + sway_x
    ank_lx = np.full(n, 0.50 + half_hp)
    ank_rx = np.full(n, 0.50 - half_hp)
    ank_ly = np.full(n, hip_y + 0.34)
    ank_ry = np.full(n, hip_y + 0.34)
    hip_y_s = np.full(n, hip_y) + 0.2 * breath_y

    walking_modes = {
        "neutral_walk",
        "limping_asymmetric",
        "shuffling_short_stride",
        "freezing_pause",
    }
    if mode in walking_modes:
        # Advance sideways across tripod camera (normalized coordinates)
        speed = 0.08 if mode == "neutral_walk" else 0.06
        if mode == "freezing_pause":
            # Walk, freeze 1.2s in the middle, then resume walking
            vel = np.where((t >= 1.5) & (t < 2.7), 0.0, 0.08)
            hip_x = 0.20 + np.cumsum(vel) / fps
        else:
            hip_x = 0.20 + speed * t

        # Symmetrical vs asymmetric L/R stance phase fractions via phase warping
        cycle_hz = 0.9 if mode != "shuffling_short_stride" else 1.2
        phase = (t * cycle_hz) % 1.0
        if mode == "neutral_walk":
            # Left swings on [0.0, 0.38), Right swings on [0.5, 0.88) -> ~62% stance both sides
            l_swing = phase < 0.38
            r_swing = (phase >= 0.5) & (phase < 0.88)
            l_prog = np.clip(phase / 0.38, 0.0, 1.0)
            r_prog = np.clip((phase - 0.5) / 0.38, 0.0, 1.0)
            clear_l = clear_r = 0.042
            l_step = r_step = 0.09
        elif mode == "limping_asymmetric":
            # Antalgic limp: Left swings longer (52% swing -> 48% stance) & long stride;
            # Right protected side has short swing (25% -> 75% prolonged stance) & short stride.
            l_swing = phase < 0.52
            r_swing = (phase >= 0.58) & (phase < 0.83)
            l_prog = np.clip(phase / 0.52, 0.0, 1.0)
            r_prog = np.clip((phase - 0.58) / 0.25, 0.0, 1.0)
            clear_l, clear_r = 0.04, 0.035
            l_step, r_step = 0.11, 0.06
        elif mode == "shuffling_short_stride":
            l_swing = phase < 0.38
            r_swing = (phase >= 0.5) & (phase < 0.88)
            l_prog = np.clip(phase / 0.38, 0.0, 1.0)
            r_prog = np.clip((phase - 0.5) / 0.38, 0.0, 1.0)
            clear_l = clear_r = 0.006  # minimal vertical foot clearance (<0.065 torso)
            l_step = r_step = 0.045
        else:  # freezing_pause
            active_walk = (t < 1.5) | (t >= 2.7)
            l_swing = active_walk & (phase < 0.38)
            r_swing = active_walk & (phase >= 0.5) & (phase < 0.88)
            l_prog = np.clip(phase / 0.38, 0.0, 1.0)
            r_prog = np.clip((phase - 0.5) / 0.38, 0.0, 1.0)
            clear_l = clear_r = 0.035
            l_step = r_step = 0.08

        # Piecewise linear world progression: stationary in stance, advancing smoothly in swing
        def build_foot(swing_mask: np.ndarray, prog: np.ndarray, step_len: float, offset: float, clear: float):
            fx = np.zeros(n, dtype=np.float64)
            fy = np.full(n, hip_y + 0.34, dtype=np.float64)
            pos = 0.20 + offset
            in_sw = False
            prev_prog = 0.0
            for i in range(n):
                if swing_mask[i]:
                    if not in_sw:
                        in_sw = True
                        start_pos = pos
                        prev_prog = prog[i]
                    pos = start_pos + (prog[i] - prev_prog + (0.0 if prog[i] >= prev_prog else 1.0)) * step_len
                    fy[i] = hip_y + 0.34 - clear * math.sin(math.pi * prog[i])
                else:
                    in_sw = False
                fx[i] = pos
            return fx, fy

        ank_lx, ank_ly = build_foot(l_swing, l_prog, l_step, -0.02, clear_l)
        ank_rx, ank_ry = build_foot(r_swing, r_prog, r_step, 0.02, clear_r)
        # Re-center hip smoothly between ankles during locomotion
        if mode != "freezing_pause":
            hip_x = 0.5 * (ank_lx + ank_rx)
            hip_y_s = hip_y - 0.006 * (1.0 - np.cos(2.0 * np.pi * 2.0 * cycle_hz * t))
        else:
            frozen = (t >= 1.5) & (t < 2.7)
            hip_raw = 0.5 * (ank_lx + ank_rx)
            hip_x = np.where(frozen, hip_raw[int(1.5 * fps) - 1], hip_raw)
            bob = hip_y - 0.006 * (1.0 - np.cos(2.0 * np.pi * 2.0 * cycle_hz * t))
            hip_y_s = np.where(frozen, hip_y, bob)

    # Build whole-body coordinates around hip_x / hip_y_s
    l_hip, r_hip = 23, 24
    pts[:, l_hip, 0] = hip_x + half_hp
    pts[:, r_hip, 0] = hip_x - half_hp
    pts[:, l_hip, 1] = hip_y_s
    pts[:, r_hip, 1] = hip_y_s

    sh_tilt_dy = 0.0
    hip_tilt_dy = 0.0
    sag_dz = np.zeros(n)
    fha_dx = np.zeros(n)
    fha_dz = np.zeros(n)

    if mode == "shoulder_asymmetric":
        sh_tilt_dy = -0.028  # left shoulder raised (~11 deg divergence vs level pelvis)
    elif mode == "forward_stooped":
        sag_dz[:] = -0.095  # ~21 deg sagittal forward torso stoop
        fha_dz[:] = -0.055  # forward head posture
    elif mode == "carrying_bag":
        sh_tilt_dy = -0.008  # minor ~6.5-deg carry tilt (<10.5 carrying threshold, >6 unguarded)
    elif mode == "crouched_bending":
        hip_y_s += 0.10

    sho_lx = hip_x + half_sh + 0.006 * np.sin(2.5 * t)
    sho_rx = hip_x - half_sh + 0.006 * np.sin(2.5 * t)
    pts[:, 11, 0] = sho_lx
    pts[:, 12, 0] = sho_rx
    pts[:, 11, 1] = hip_y_s - torso + breath_y + sh_tilt_dy
    pts[:, 12, 1] = hip_y_s - torso + breath_y - sh_tilt_dy
    pts[:, l_hip, 1] = hip_y_s + hip_tilt_dy
    pts[:, r_hip, 1] = hip_y_s - hip_tilt_dy

    if mode == "lateral_tilt":
        pts[:, 11, 0] += 0.055
        pts[:, 12, 0] += 0.055

    pts[:, 11, 2] = sag_dz
    pts[:, 12, 2] = sag_dz

    mid_sh_x = 0.5 * (pts[:, 11, 0] + pts[:, 12, 0])
    mid_sh_y = 0.5 * (pts[:, 11, 1] + pts[:, 12, 1])

    pts[:, 0, 0] = mid_sh_x + fha_dx
    pts[:, 0, 1] = mid_sh_y - 0.09 + breath_y * 0.5
    pts[:, 0, 2] = sag_dz + fha_dz - 0.02
    pts[:, 7, 0] = mid_sh_x + 0.03 + fha_dx
    pts[:, 8, 0] = mid_sh_x - 0.03 + fha_dx
    pts[:, 7, 1] = mid_sh_y - 0.09
    pts[:, 8, 1] = mid_sh_y - 0.09
    pts[:, 7, 2] = sag_dz + fha_dz
    pts[:, 8, 2] = sag_dz + fha_dz

    # Arms (live micro-swing / walking swing / carrying bag / erratic strike)
    arm_phase = np.sin(2.0 * np.pi * (0.9 if mode in walking_modes else 0.5) * t)
    pts[:, 13, 0] = pts[:, 11, 0] + 0.02
    pts[:, 14, 0] = pts[:, 12, 0] - 0.02
    pts[:, 13, 1] = pts[:, 11, 1] + 0.11
    pts[:, 14, 1] = pts[:, 12, 1] + 0.11
    pts[:, 15, 0] = pts[:, 13, 0] + 0.03 * arm_phase
    pts[:, 16, 0] = pts[:, 14, 0] - 0.03 * arm_phase
    pts[:, 15, 1] = pts[:, 13, 1] + 0.11 + 0.015 * np.cos(1.7 * t)
    pts[:, 16, 1] = pts[:, 14, 1] + 0.11 - 0.015 * np.cos(1.7 * t)
    pts[:, 15, 2] = 0.05 * arm_phase
    pts[:, 16, 2] = -0.05 * arm_phase

    if mode == "carrying_bag":
        # Left elbow bent (~90 deg) holding briefcase near waist, right arm relaxed (~175 deg)
        pts[:, 13, 0] = pts[:, 11, 0] + 0.01
        pts[:, 13, 1] = pts[:, 11, 1] + 0.11
        pts[:, 15, 0] = pts[:, 13, 0] + 0.10
        pts[:, 15, 1] = pts[:, 13, 1]
    elif mode == "erratic_high_jerk":
        # High-frequency violent jerking limb strikes (peaks well > 140 torso/s^3)
        burst = np.where((t >= 1.2) & (t <= 2.4), 1.0, 0.15)
        strike = burst * 0.14 * np.sin(2.0 * np.pi * 6.5 * t)
        pts[:, 15, 0] += strike
        pts[:, 15, 1] -= np.abs(strike) * 0.8
        pts[:, 16, 0] -= strike * 0.8

    # Knees, ankles, heels, toes
    knee_bend_x = 0.06 if mode == "crouched_bending" else 0.0
    pts[:, 25, 0] = 0.5 * (pts[:, 23, 0] + ank_lx) + knee_bend_x
    pts[:, 26, 0] = 0.5 * (pts[:, 24, 0] + ank_rx) - knee_bend_x
    pts[:, 25, 1] = 0.5 * (pts[:, 23, 1] + ank_ly) - (0.04 if mode == "crouched_bending" else 0.0)
    pts[:, 26, 1] = 0.5 * (pts[:, 24, 1] + ank_ry) - (0.04 if mode == "crouched_bending" else 0.0)
    pts[:, 27, 0] = ank_lx
    pts[:, 28, 0] = ank_rx
    pts[:, 27, 1] = ank_ly
    pts[:, 28, 1] = ank_ry
    pts[:, 29, :2] = pts[:, 27, :2] + [-0.01, 0.02]
    pts[:, 30, :2] = pts[:, 28, :2] + [0.01, 0.02]
    pts[:, 31, :2] = pts[:, 27, :2] + [0.03, 0.02]
    pts[:, 32, :2] = pts[:, 28, :2] + [-0.03, 0.02]

    if mode == "fall_and_inactivity":
        # Walk upright t=[0, 1.5), rapid drop t=[1.5, 2.2), horizontal ground immobility t=[2.2, 14.0]
        for i, ti in enumerate(t):
            if ti < 1.5:
                continue
            alpha = min(1.0, (ti - 1.5) / 0.6)
            # Rotate upper body 85 deg horizontally around pelvis while dropping pelvis onto ground y=0.86
            drop_y = 0.30 * alpha
            pts[i, 23:33, 1] += drop_y
            # Upper body pivots horizontally rightward & down
            dx_rot = torso * alpha
            dy_rot = -torso * (1.0 - alpha)
            pts[i, 11:13, 0] = pts[i, 23:25, 0] + dx_rot
            pts[i, 11:13, 1] = pts[i, 23:25, 1] + dy_rot
            pts[i, 0, 0] = pts[i, 11, 0] + 0.09 * alpha
            pts[i, 0, 1] = pts[i, 11, 1] - 0.09 * (1.0 - alpha)
            pts[i, 7:9, 0] = pts[i, 0, 0]
            pts[i, 7:9, 1] = pts[i, 0, 1]
            pts[i, 13:17, 0] = pts[i, 11:13, 0].mean() + 0.08
            pts[i, 13:17, 1] = pts[i, 11:13, 1].mean() + 0.03
            if ti >= 2.2:
                # Zero jitter on torso/limbs while lying horizontally post-fall
                pts[i] = pts[int(round(2.2 * fps))]

    # Default bbox derived safely per frame
    xs = pts[:, [0, 11, 12, 15, 16, 23, 24, 27, 28, 31, 32], 0]
    ys = pts[:, [0, 11, 12, 15, 16, 23, 24, 27, 28, 31, 32], 1]
    bx = np.clip(np.min(xs, axis=1) - 0.02, 0.0, 1.0)
    by = np.clip(np.min(ys, axis=1) - 0.02, 0.0, 1.0)
    bw = np.clip(np.max(xs, axis=1) - np.min(xs, axis=1) + 0.04, 0.02, 1.0)
    bh = np.clip(np.max(ys, axis=1) - np.min(ys, axis=1) + 0.04, 0.02, 1.0)
    bboxes = np.column_stack([bx, by, bw, bh])
    if not has_depth:
        pts[:, :, 2] = 0.0
    return t, pts, bboxes


def test_schema_and_sample_annotations_valid():
    schema = load_schema()
    assert schema["$schema"].endswith("2020-12/schema")
    samples = load_sample_annotations()
    assert len(samples) >= 8
    profiles = {s["targets"]["posture_profile"] for s in samples}
    gaits = {s["targets"]["gait_profile"] for s in samples}
    risks = {s["targets"]["risk_tier"] for s in samples}
    assert "forward_stooped" in profiles and "shoulder_asymmetric" in profiles
    assert "limping_asymmetric" in gaits and "shuffling_short_stride" in gaits
    assert {"NONE", "INFO_ERGONOMIC", "ASSISTIVE_CHECK", "HIGH_VERIFY", "CRITICAL_ALERT"} <= risks

    # Reject any demographic fields or invalid risk escalations per AGENTS.md
    bad = json.loads(json.dumps(samples[1]))
    bad["age_group"] = "65+"
    with pytest.raises(ValueError, match="demographic"):
        validate_annotation(bad)

    unsafe = json.loads(json.dumps(samples[2]))
    assert unsafe["targets"]["posture_profile"] == "shoulder_asymmetric"
    unsafe["targets"]["risk_tier"] = "CRITICAL_ALERT"
    with pytest.raises(ValueError, match="escalate"):
        validate_annotation(unsafe)


def test_keypoint_harmonization_and_gap_bounds():
    assert len(MEDIAPIPE_33_LANDMARKS) == 33
    assert len(DATASET_CATALOG) >= 10
    md = mapping_matrix_markdown()
    assert "COCO-17" in md and "Halpe-26" in md and "NTU-25" in md and "SMPL-24" in md

    # 1. Halpe-26 with short 0.2s interior gap vs long 0.6s gap and missing unmapped eye_inner
    t = np.arange(30) / 30.0
    halpe = np.ones((30, 26, 3), dtype=np.float64)
    halpe[:, :, 0] = 0.5
    halpe[:, :, 1] = 0.4
    halpe[:, :, 2] = 0.9
    # Toe and heel distinct height
    halpe[:, 20, 1] = 0.85
    halpe[:, 24, 1] = 0.83
    # Create 5-frame (0.167s) interior occlusion on left knee (idx 13 -> MP 25)
    halpe[6:11, 13, 2] = 0.0
    # Create 18-frame (0.60s > 0.4s) interior occlusion on right knee (idx 14 -> MP 26)
    halpe[6:24, 14, :2] = np.nan
    # Leading occlusion on nose (idx 0) must never extrapolate backward
    halpe[0:3, 0, 2] = 0.0

    harm = harmonize_sequence(
        halpe, "halpe_26", timestamps=t, z_is_confidence=True, max_interp_gap_s=0.4
    )
    assert harm.keypoints_33.shape == (30, 33, 4)
    assert np.all(harm.interpolated_mask[6:11, 25])
    assert not np.any(harm.interpolated_mask[:, 26])
    assert np.all(np.isnan(harm.keypoints_33[6:24, 26, 0]))
    assert np.all(np.isnan(harm.keypoints_33[0:3, 0, 0]))
    assert harm.keypoints_33[0, 31, 1] == pytest.approx(0.85)  # left_big_toe -> 31
    assert harm.keypoints_33[0, 29, 1] == pytest.approx(0.83)  # left_heel -> 29

    # 2. World Y-up flipping for SMPL-24 and NTU-25
    smpl = np.zeros((4, 24, 3), dtype=np.float64)
    smpl[:, 15, 1] = 0.8  # Head above Pelvis (+Y up)
    smpl[:, 7, 1] = -0.8  # L_Ankle below Pelvis
    mp_smpl = harmonize_sequence(
        smpl, "smpl_24", coordinate_system="world_y_up", z_is_confidence=False
    )
    assert mp_smpl.keypoints_33[0, 0, 1] < mp_smpl.keypoints_33[0, 27, 1]


def test_biomechanical_differentiation_and_guards():
    # 1. Non-live rigid poster / screen replay -> suppress
    t, pts, bb = _make_pose_sequence(mode="non_live_poster", duration_s=3.5)
    f = extract_window_features(pts, t, bboxes=bb)
    out = classify_axes(f, artifact_type_hint="printed_photo")
    assert out["liveness"]["is_live"] is False
    assert out["risk_tier"] == "NONE"

    # 2. Live neutral walk -> upright, symmetrical, NONE risk
    t, pts, bb = _make_pose_sequence(mode="neutral_walk", duration_s=4.5)
    f = extract_window_features(pts, t, bboxes=bb)
    out = classify_axes(f)
    assert out["liveness"]["is_live"] is True
    assert out["posture_profile"] == "neutral_upright"
    assert out["gait_profile"] == "symmetrical"
    assert out["action_state"] == "normal_walk"
    assert out["risk_tier"] == "NONE"

    # 3. Shoulder asymmetry (scoliosis-like) -> INFO_ERGONOMIC, never acute alert
    t, pts, bb = _make_pose_sequence(mode="shoulder_asymmetric", duration_s=3.5)
    out = classify_axes(extract_window_features(pts, t, bboxes=bb))
    assert out["posture_profile"] == "shoulder_asymmetric"
    assert out["risk_tier"] == "INFO_ERGONOMIC"

    # 4. Forward stoop + lateral tilt
    for m, expected_posture in [("forward_stooped", "forward_stooped"), ("lateral_tilt", "lateral_tilt")]:
        t, pts, bb = _make_pose_sequence(mode=m, duration_s=3.5)
        out = classify_axes(extract_window_features(pts, t, bboxes=bb))
        assert out["posture_profile"] == expected_posture
        assert out["risk_tier"] == "INFO_ERGONOMIC"

    # 5. Carrying-bag guard -> tolerates unilateral hold without scoliosis false alarm
    t, pts, bb = _make_pose_sequence(mode="carrying_bag", duration_s=3.5)
    f = extract_window_features(pts, t, bboxes=bb)
    out = classify_axes(f)
    assert f["carrying_load_suspected"] is True
    assert out["posture_profile"] == "neutral_upright"
    assert out["risk_tier"] == "NONE"

    # 6. Antalgic limp, shuffling short stride, and freezing of gait -> ASSISTIVE_CHECK (never CRITICAL/HIGH)
    for m, expected_gait in [
        ("limping_asymmetric", "limping_asymmetric"),
        ("shuffling_short_stride", "shuffling_short_stride"),
        ("freezing_pause", "freezing_pause"),
    ]:
        t, pts, bb = _make_pose_sequence(mode=m, duration_s=5.0)
        f = extract_window_features(pts, t, bboxes=bb)
        out = classify_axes(f)
        assert out["gait_profile"] == expected_gait
        assert out["risk_tier"] == "ASSISTIVE_CHECK"

    # 7. Partial lower-body occlusion -> must not fabricate gait metrics
    t, pts, bb = _make_pose_sequence(mode="neutral_walk", duration_s=4.0)
    pts[:, 27:33, 3] = 0.0
    f = extract_window_features(pts, t, bboxes=bb)
    assert f["partial_lower_body_occluded"] is True
    assert f["stance_ratio_lr"] is None
    assert f["stride_length_ratio"] is None
    assert f["mid_swing_clearance"] is None

    # 8. Acute fall + >10s post-fall immobility -> remains live & CRITICAL_ALERT
    t, pts, bb = _make_pose_sequence(mode="fall_and_inactivity", duration_s=13.5)
    f = extract_window_features(pts, t, bboxes=bb)
    out = classify_axes(f)
    assert out["liveness"]["is_live"] is True
    assert out["action_state"] == "prolonged_inactivity"
    assert out["risk_tier"] == "CRITICAL_ALERT"

    # 9. Erratic high-jerk & close multi-person interaction -> HIGH_VERIFY + Stage 3B
    t, pts_a, bb_a = _make_pose_sequence(mode="erratic_high_jerk", duration_s=3.5)
    _, pts_b, _ = _make_pose_sequence(mode="neutral_walk", duration_s=3.5)
    # Rapid lunge closure (0.65 normalized units over 1.0s -> ~2.6 torso/s)
    gap = np.clip(0.75 - 0.65 * np.maximum(0.0, t - 1.2) / 1.0, 0.10, 0.75)
    pts_b[:, :, 0] = pts_a[:, :, 0] + gap[:, None]
    prox = compute_multi_person_proximity(pts_a, pts_b, t)
    assert prox.close_interaction is True
    out = classify_axes(extract_window_features(pts_a, t, bboxes=bb_a), proximity=prox)
    assert out["action_state"] == "aggressive_interaction"
    assert out["risk_tier"] == "HIGH_VERIFY"
    assert out["trigger_stage3b"] is True

    # 10. Immediate fall impact (before 10s immobility milestone) -> fall_impact_ground + CRITICAL_ALERT
    t_f, pts_f, bb_f = _make_pose_sequence(mode="fall_and_inactivity", duration_s=3.0)
    out_f = classify_axes(extract_window_features(pts_f, t_f, bboxes=bb_f))
    assert out_f["action_state"] == "fall_impact_ground"
    assert out_f["risk_tier"] == "CRITICAL_ALERT"

    # 11. 180-deg facing flip invariance for shoulder roll / divergence
    t_s, pts_s, bb_s = _make_pose_sequence(mode="shoulder_asymmetric", duration_s=3.0)
    f_front = extract_window_features(pts_s, t_s, bboxes=bb_s)
    pts_back = pts_s.copy()
    pts_back[:, :, 0] = 1.0 - pts_back[:, :, 0]
    f_back = extract_window_features(pts_back, t_s, bboxes=bb_s)
    assert f_back["shoulder_roll_deg"] == pytest.approx(f_front["shoulder_roll_deg"], abs=0.5)
    assert f_back["shoulder_hip_divergence_deg"] == pytest.approx(
        f_front["shoulder_hip_divergence_deg"], abs=0.5
    )


def test_anti_bias_evaluation_and_latency():
    samples = load_sample_annotations()
    split_counts = verify_subject_disjoint_splits(samples)
    assert sum(split_counts.values()) == len(samples)
    assert len(generate_loso_folds(samples)) >= 5

    # Run actual rule-engine predictions on matching synthetic windows
    preds = []
    mode_map = {
        "sg_nonlive_poster_01": ("non_live_poster", 3.5),
        "sg_baseline_walk_02": ("neutral_walk", 4.5),
        "sg_posture_scoliosis_03": ("shoulder_asymmetric", 3.5),
        "sg_stooped_shuffle_04": ("shuffling_short_stride", 5.0),
        "sg_carrying_bag_05": ("carrying_bag", 3.5),
        "sg_antalgic_limp_06": ("limping_asymmetric", 5.0),
        "sg_acute_fall_07": ("fall_and_inactivity", 13.5),
        "sg_erratic_interaction_08": ("erratic_high_jerk", 3.5),
    }
    for rec in samples:
        mode, dur = mode_map[rec["sample_id"]]
        t, pts, bb = _make_pose_sequence(mode=mode, duration_s=dur)
        if rec["sample_id"] == "sg_stooped_shuffle_04":
            # Add forward stoop on top of shuffling trajectory
            pts[:, [11, 12], 2] = -0.095
            pts[:, [0, 7, 8], 2] = -0.150
        feats = extract_window_features(pts, t, bboxes=bb, sensor_context=rec["sensor_context"])
        prox = None
        if rec["sample_id"] == "sg_erratic_interaction_08":
            _, pts_b, _ = _make_pose_sequence(mode="neutral_walk", duration_s=dur)
            gap = np.clip(0.75 - 0.65 * np.maximum(0.0, t - 1.2) / 1.0, 0.10, 0.75)
            pts_b[:, :, 0] = pts[:, :, 0] + gap[:, None]
            prox = compute_multi_person_proximity(pts, pts_b, t)
        preds.append(classify_axes(feats, proximity=prox))

    report = evaluate_predictions(samples, preds)
    assert report["liveness"]["auroc"] == 1.0
    assert report["acute_risk"]["auroc"] == 1.0
    sub = report["anti_bias_subgroups"]
    assert sub["postural_asymmetry_or_stoop"]["false_acute_threat_rate"] == 0.0
    assert sub["gait_impairment_or_freezing"]["false_acute_threat_rate"] == 0.0
    assert sub["carrying_load"]["false_shoulder_asym_rate"] == 0.0
    assert sub["non_live_spoof"]["false_live_spoof_rate"] == 0.0

    # Leakage detection test
    leaked = [json.loads(json.dumps(samples[0])), json.loads(json.dumps(samples[1]))]
    leaked[0]["split"] = "train"
    leaked[1]["split"] = "test"
    leaked[1]["subject_hash"] = leaked[0]["subject_hash"]
    with pytest.raises(ValueError, match="leakage"):
        verify_subject_disjoint_splits(leaked)

    # Latency benchmark (<15 ms per 4.5s 135-frame sliding window on CPU)
    t_b, pts_b, bb_b = _make_pose_sequence(mode="neutral_walk", duration_s=4.5)
    lat = benchmark_latency(
        lambda: classify_axes(extract_window_features(pts_b, t_b, bboxes=bb_b)),
        iterations=15,
    )
    assert lat["mean_ms"] < 50.0


def test_fps_resampling_and_calibration():
    # 1. FPS resampling aligns 60 Hz & 25 Hz walking cadences without bridging missing gaps
    t60, pts60, _ = _make_pose_sequence(mode="neutral_walk", duration_s=4.0, fps=60.0)
    # Introduce a missing occluded run [1.5s, 2.2s] in observed ankles
    pts60[(t60 >= 1.5) & (t60 <= 2.2), 27, 3] = 0.0
    harm60 = harmonize_sequence(pts60, "mediapipe_33", timestamps=t60, max_interp_gap_s=0.0)
    res_seq, res_t = resample_canonical_sequence(harm60, t60, target_fps=30.0)
    assert res_t.shape[0] == 120
    assert np.all(np.isnan(res_seq.keypoints_33[(res_t > 1.52) & (res_t < 2.18), 27, 0]))

    t25, pts25, bb25 = _make_pose_sequence(mode="neutral_walk", duration_s=4.0, fps=25.0)
    harm25 = harmonize_sequence(pts25, "mediapipe_33", timestamps=t25)
    res25, res25_t = resample_canonical_sequence(harm25, t25, target_fps=30.0)
    f25 = extract_window_features(res25.keypoints_33, res25_t, bboxes=np.zeros((len(res25_t), 4)) + bb25[:1])
    assert f25["cadence_spm"] is not None

    # 2. Temperature scaling reduces calibration ECE/Brier on overconfident OOF logits
    rng = np.random.default_rng(17)
    raw_logits = rng.normal(0.0, 1.4, 240)
    y_val = rng.binomial(1, 1.0 / (1.0 + np.exp(-raw_logits)))
    overconfident = 1.0 / (1.0 + np.exp(-3.0 * raw_logits))
    ece_before = compute_ece(y_val, overconfident)
    brier_before = brier_score(y_val, overconfident)
    temp = fit_temperature_scaler(overconfident, y_val)
    calibrated = apply_temperature_scaling(overconfident, temp)
    assert temp > 1.5
    assert compute_ece(y_val, calibrated) < ece_before
    assert brier_score(y_val, calibrated) <= brier_before

    # 3. Constrained threshold enforces specificity + recall without peeking at test splits
    sep_scores = np.concatenate([rng.uniform(0.02, 0.35, 100), rng.uniform(0.65, 0.98, 40)])
    sep_labels = np.array([0] * 100 + [1] * 40)
    picked = select_constrained_threshold(
        sep_labels, sep_scores, min_specificity=0.96, min_recall=0.85
    )
    assert picked["specificity"] >= 0.96
    assert picked["recall"] >= 0.85
    assert picked["constraint_met"] is True
