"""Vectorized biomechanical feature extractor and orthogonal classifier.

Research-only module for eye-level / tripod camera sequences (33-landmark
MediaPipe coordinates normalized by pelvis midpoint and robust torso length).
Strictly keeps postural/gait differences separate from acute hazard alerts.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

import numpy as np

# Canonical MediaPipe-33 indices
NOSE = 0
L_EAR, R_EAR = 7, 8
L_SHO, R_SHO = 11, 12
L_ELB, R_ELB = 13, 14
L_WRI, R_WRI = 15, 16
L_HIP, R_HIP = 23, 24
L_KNE, R_KNE = 25, 26
L_ANK, R_ANK = 27, 28
L_HEEL, R_HEEL = 29, 30
L_FOOT, R_FOOT = 31, 32


THRESHOLDS: dict[str, Any] = {
    "min_visibility": 0.45,
    "min_liveness_score": 0.45,
    "static_local_std": 1.8e-3,
    "static_sway_entropy": 0.35,
    "flat_depth_span": 0.015,
    "neutral_shoulder_roll_deg": 5.0,
    "shoulder_hip_divergence_deg": 6.0,
    "carrying_shoulder_divergence_deg": 10.5,
    "forward_stoop_deg": 16.0,
    "lateral_lean_deg": 10.0,
    "forward_head_deg": 20.0,
    "crouch_knee_deg": 125.0,
    "crouch_hip_height_ratio": 0.72,
    "stance_vel_thresh_tps": 0.32,
    "walk_speed_thresh_tps": 0.22,
    "freeze_vel_thresh_tps": 0.08,
    "freeze_min_duration_s": 0.8,
    "stance_asymmetry_ratio": 1.15,
    "prolonged_stance_pct": 65.0,
    "stride_asymmetry_ratio": 1.15,
    "shuffling_clearance_torso": 0.065,
    "fall_drop_vel_tps": -1.35,
    "fall_horizontal_lean_deg": 48.0,
    "fall_bbox_ratio": 0.85,
    "immobility_disp_torso": 0.035,
    "immobility_alert_s": 10.0,
    "erratic_jerk_tps3": 220.0,
    "proximity_closure_tps": 1.2,
    "proximity_distance_torso": 0.85,
}


def _safe_stat(fn, arr: np.ndarray, default: float = 0.0, *args: Any) -> float:
    finite = arr[np.isfinite(arr)] if arr.ndim == 1 else arr
    if finite.size == 0 or not np.any(np.isfinite(finite)):
        return default
    val = float(fn(finite, *args))
    return val if math.isfinite(val) else default


def _smooth5(arr: np.ndarray) -> np.ndarray:
    """Apply symmetric 5-tap [1,2,3,2,1]/9 temporal filter along axis 0, NaN-safely."""
    if arr.shape[0] < 5:
        return arr
    pad = np.pad(arr, ((2, 2),) + ((0, 0),) * (arr.ndim - 1), mode="edge")
    weights = np.array([1.0, 2.0, 3.0, 2.0, 1.0], dtype=np.float64) / 9.0
    out = np.zeros_like(arr, dtype=np.float64)
    for k, w in enumerate(weights):
        out += w * pad[k : k + arr.shape[0]]
    return np.where(np.isfinite(arr), out, arr)


@dataclass(frozen=True)
class MultiPersonProximity:
    """Inter-person spacing and closure kinematics for two tracked subjects."""

    min_distance_torso: float
    max_closure_rate_tps: float
    close_interaction: bool


def _nan_diff(values: np.ndarray, t: np.ndarray) -> np.ndarray:
    """Finite time derivative along axis 0 keeping length T cleanly."""
    if values.shape[0] < 2:
        return np.zeros_like(values)
    dt = np.diff(t)
    dt = np.where(dt > 1e-4, dt, np.nan)
    shape = (dt.shape[0],) + (1,) * (values.ndim - 1)
    d = np.diff(values, axis=0) / dt.reshape(shape)
    out = np.empty_like(values, dtype=np.float64)
    out[0] = d[0]
    out[1:] = d
    return out


def _shannon_entropy(values: np.ndarray, bins: int = 12, upper: float = 0.03) -> float:
    """Normalized Shannon entropy of micro-displacement magnitudes."""
    valid = values[np.isfinite(values)]
    if valid.size < 4 or float(np.max(valid)) < 1e-9:
        return 0.0
    hist, _ = np.histogram(np.clip(valid, 0.0, upper), bins=bins, range=(0.0, upper))
    total = hist.sum()
    if total == 0:
        return 0.0
    p = hist[hist > 0] / total
    return float(-np.sum(p * np.log2(p)) / math.log2(bins))


def _joint_angle_deg(a: np.ndarray, b: np.ndarray, c: np.ndarray) -> np.ndarray:
    """Compute angle ABC in degrees for arrays shaped (T, 3)."""
    v1 = a - b
    v2 = c - b
    n1 = np.linalg.norm(v1, axis=-1)
    n2 = np.linalg.norm(v2, axis=-1)
    denom = np.where((n1 > 1e-6) & (n2 > 1e-6), n1 * n2, np.nan)
    dot = np.sum(v1 * v2, axis=-1)
    cos_a = np.clip(dot / denom, -1.0, 1.0)
    return np.degrees(np.arccos(cos_a))


def _bilateral_roll_deg(
    left: np.ndarray, right: np.ndarray, has_depth: bool
) -> tuple[np.ndarray, np.ndarray]:
    """Signed coronal roll angle in [-90, 90] deg avoiding 180-deg facing wrap bugs.

    Returns (angle_deg, coronal_span_2d).
    """
    dx = left[:, 0] - right[:, 0]
    dy = left[:, 1] - right[:, 1]
    dz = left[:, 2] - right[:, 2] if has_depth else np.zeros_like(dx)
    horiz_2d = np.abs(dx)
    horiz = np.hypot(dx, dz) if has_depth else horiz_2d
    roll = np.degrees(np.arctan2(dy, np.maximum(horiz, 1e-4)))
    return roll, horiz_2d


def _affine_rigidity_residual(norm_local: np.ndarray, valid_mask: np.ndarray) -> float:
    """Residual motion variance after subtracting rigid 2D translation+scale."""
    t_steps = norm_local.shape[0]
    if t_steps < 4:
        return 0.0
    upper_idx = np.array([NOSE, L_SHO, R_SHO, L_ELB, R_ELB, L_WRI, R_WRI, L_HIP, R_HIP])
    pts = norm_local[:, upper_idx, :2]
    vis = valid_mask[:, upper_idx]
    keep = vis.mean(axis=1) >= 0.7
    if keep.sum() < 4:
        return 0.0
    sub = pts[keep]
    # Center & scale normalize each frame (2D similarity invariance matches rigid camera pan/zoom)
    centered = sub - np.nanmean(sub, axis=1, keepdims=True)
    rms = np.sqrt(np.nanmean(np.sum(centered**2, axis=-1), axis=1))
    rms = np.maximum(rms[:, None, None], 1e-4)
    shape_seq = centered / rms
    temporal_std = np.nanstd(shape_seq, axis=0)
    return float(np.nanmean(temporal_std))


def _contiguous_runs(mask: np.ndarray) -> list[tuple[int, int]]:
    """Return (start_idx, end_idx) inclusive runs where boolean mask is True."""
    if not mask.size or not np.any(mask):
        return []
    padded = np.concatenate(([False], mask, [False]))
    starts = np.flatnonzero(~padded[:-1] & padded[1:])
    ends = np.flatnonzero(padded[:-1] & ~padded[1:]) - 1
    return list(zip(starts.tolist(), ends.tolist(), strict=True))


def _window_slice(t: np.ndarray, duration_s: float) -> slice:
    """Slice indices covering the trailing `duration_s` seconds."""
    if t.size <= 1:
        return slice(0, t.size)
    start_t = float(t[-1]) - duration_s
    idx = int(np.searchsorted(t, start_t, side="left"))
    return slice(max(0, min(idx, t.size - 1)), t.size)


def compute_multi_person_proximity(
    seq_a: np.ndarray,
    seq_b: np.ndarray,
    timestamps: np.ndarray,
    min_visibility: float = THRESHOLDS["min_visibility"],
) -> MultiPersonProximity:
    """Measure normalized inter-skeleton minimum distance and closure speed."""
    a = np.asarray(seq_a, dtype=np.float64)
    b = np.asarray(seq_b, dtype=np.float64)
    t = np.asarray(timestamps, dtype=np.float64)
    if a.shape != b.shape or a.ndim != 3 or a.shape[1] != 33:
        raise ValueError("Expected matching (T, 33, 4) sequences")
    if t.shape != (a.shape[0],):
        raise ValueError("timestamps length must match sequences")

    def pelvis_and_scale(seq: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        vis = seq[:, :, 3] >= min_visibility
        hip_ok = vis[:, L_HIP] & vis[:, R_HIP]
        sho_ok = vis[:, L_SHO] & vis[:, R_SHO]
        mid_hip = (seq[:, L_HIP, :3] + seq[:, R_HIP, :3]) / 2.0
        mid_sho = (seq[:, L_SHO, :3] + seq[:, R_SHO, :3]) / 2.0
        mid_hip[~hip_ok] = np.nan
        mid_sho[~sho_ok] = np.nan
        tlen = np.linalg.norm(mid_sho - mid_hip, axis=-1)
        scale = float(np.nanmedian(tlen)) if np.any(np.isfinite(tlen)) else 0.25
        return mid_hip, np.maximum(scale, 1e-3)

    hip_a, scale_a = pelvis_and_scale(a)
    hip_b, scale_b = pelvis_and_scale(b)
    scale = 0.5 * (scale_a + scale_b)
    dist = np.linalg.norm(hip_a[:, :2] - hip_b[:, :2], axis=-1) / scale
    valid = np.isfinite(dist)
    if not np.any(valid):
        return MultiPersonProximity(
            min_distance_torso=float("inf"),
            max_closure_rate_tps=0.0,
            close_interaction=False,
        )
    vel = -_nan_diff(dist, t)  # positive when closing distance
    min_d = float(np.nanmin(dist))
    max_close = float(np.nanmax(np.where(np.isfinite(vel), vel, 0.0)))
    return MultiPersonProximity(
        min_distance_torso=round(min_d, 4),
        max_closure_rate_tps=round(max(0.0, max_close), 4),
        close_interaction=bool(
            min_d <= THRESHOLDS["proximity_distance_torso"]
            and max_close >= THRESHOLDS["proximity_closure_tps"]
        ),
    )


def extract_window_features(
    keypoints_33: np.ndarray,
    timestamps: np.ndarray,
    *,
    bboxes: np.ndarray | None = None,
    sensor_context: dict[str, Any] | None = None,
    min_visibility: float = THRESHOLDS["min_visibility"],
) -> dict[str, Any]:
    """Extract pelvis-centered, torso-scaled features across 1s / 3s / 5s windows."""
    pts = np.asarray(keypoints_33, dtype=np.float64)
    t = np.asarray(timestamps, dtype=np.float64)
    if pts.ndim != 3 or pts.shape[1:] != (33, 4):
        raise ValueError(f"Expected (T, 33, 4) keypoints, got {pts.shape}")
    if t.shape != (pts.shape[0],) or t.size < 2:
        raise ValueError("timestamps must match sequence length >= 2")
    if np.any(np.diff(t) <= 0):
        raise ValueError("timestamps must be strictly increasing")

    xyz = pts[:, :, :3].copy()
    vis = (pts[:, :, 3] >= min_visibility) & np.all(np.isfinite(xyz[:, :, :2]), axis=-1)
    xyz[~vis] = np.nan
    xyz[:, :, 2] = np.where(np.isfinite(xyz[:, :, 2]), xyz[:, :, 2], 0.0)

    has_depth = float(np.nanstd(xyz[:, :, 2])) > 1e-4

    # Core anatomical anchors
    hip_ok = vis[:, L_HIP] & vis[:, R_HIP]
    sho_ok = vis[:, L_SHO] & vis[:, R_SHO]
    mid_hip = np.where(
        hip_ok[:, None], (xyz[:, L_HIP] + xyz[:, R_HIP]) / 2.0, np.nan
    )
    mid_sho = np.where(
        sho_ok[:, None], (xyz[:, L_SHO] + xyz[:, R_SHO]) / 2.0, np.nan
    )

    # Torso scale reference across upright/valid frames
    torso_vec = mid_sho - mid_hip
    torso_2d = np.linalg.norm(torso_vec[:, :2], axis=-1)
    torso_3d = np.linalg.norm(torso_vec, axis=-1) if has_depth else torso_2d
    valid_torso = torso_3d[np.isfinite(torso_3d) & (torso_3d > 1e-4)]
    torso_scale = (
        float(np.nanpercentile(valid_torso, 75)) if valid_torso.size else 0.25
    )
    torso_scale = max(torso_scale, 1e-3)

    # Pelvis-centered, torso-scaled coordinates (invariant to height & camera distance)
    norm_local = (xyz - mid_hip[:, None, :]) / torso_scale
    norm_world = xyz / torso_scale

    # Bounding boxes
    if bboxes is not None:
        bb = np.asarray(bboxes, dtype=np.float64)
        if bb.shape != (t.size, 4):
            raise ValueError(f"Expected bboxes shape {(t.size, 4)}, got {bb.shape}")
        aspect = bb[:, 3] / np.maximum(bb[:, 2], 1e-3)
    else:
        xs = np.where(vis, xyz[:, :, 0], np.nan)
        ys = np.where(vis, xyz[:, :, 1], np.nan)
        w = np.nanmax(xs, axis=1) - np.nanmin(xs, axis=1)
        h = np.nanmax(ys, axis=1) - np.nanmin(ys, axis=1)
        aspect = h / np.maximum(w, 1e-3)
    aspect_vel = _nan_diff(aspect, t)

    # Windows (trailing 1s, 3s, 5s + full sequence)
    w1 = _window_slice(t, 1.0)
    w3 = _window_slice(t, 3.0)
    w5 = _window_slice(t, 5.0)
    win_dur = float(t[-1] - t[0])

    # 1. Liveness indicators (evaluated on trailing 3s window)
    local_diff = np.linalg.norm(np.diff(norm_local[w3], axis=0), axis=-1)
    com_disp = np.array(
        [_safe_stat(np.nanmedian, row, np.nan) for row in local_diff], dtype=np.float64
    )
    micro_sway_var = (
        _safe_stat(np.nanvar, norm_local[w3, L_SHO, :2], 0.0)
        + _safe_stat(np.nanvar, norm_local[w3, L_WRI, :2], 0.0)
        + _safe_stat(np.nanvar, norm_world[w3, NOSE, :2], 0.0)
    ) / 3.0
    micro_sway_entropy = _shannon_entropy(com_disp)
    rigidity_residual = _affine_rigidity_residual(norm_local[w3], vis[w3])
    depth_span = (
        _safe_stat(np.nanpercentile, norm_local[w3, :, 2], 0.0, 95)
        - _safe_stat(np.nanpercentile, norm_local[w3, :, 2], 0.0, 5)
        if has_depth
        else 0.0
    )

    # 2. Posture symmetry & spine alignment (evaluated over trailing 3s median)
    sh_roll, sh_span_2d = _bilateral_roll_deg(xyz[:, L_SHO], xyz[:, R_SHO], has_depth)
    hip_roll, _ = _bilateral_roll_deg(xyz[:, L_HIP], xyz[:, R_HIP], has_depth)
    # Coronal reliability guard: side-on 2D views collapse shoulder width
    coronal_span_ratio = sh_span_2d / torso_scale
    coronal_ok = sho_ok & hip_ok & ((coronal_span_ratio >= 0.14) | has_depth)

    sh_roll_med = float(np.nanmedian(sh_roll[w3])) if np.any(coronal_ok[w3]) else 0.0
    hip_roll_med = float(np.nanmedian(hip_roll[w3])) if np.any(coronal_ok[w3]) else 0.0
    divergence = abs(sh_roll_med - hip_roll_med) if np.any(coronal_ok[w3]) else 0.0

    # Trunk lean vs vertical (image top-left: upright means mid_sho_y < mid_hip_y -> -dy > 0)
    dy_up = -(mid_sho[:, 1] - mid_hip[:, 1])
    lat_dx = np.abs(mid_sho[:, 0] - mid_hip[:, 0])
    sag_dz = np.abs(mid_sho[:, 2] - mid_hip[:, 2]) if has_depth else np.zeros_like(lat_dx)
    total_horiz = np.hypot(lat_dx, sag_dz)
    trunk_lean_total = np.degrees(np.arctan2(total_horiz, dy_up))
    lateral_lean_series = np.degrees(np.arctan2(lat_dx, np.maximum(dy_up, 1e-4)))

    # On 2D profile views (narrow shoulder span), horizontal x offset reflects sagittal stoop
    sagittal_offset = np.where(
        coronal_span_ratio >= 0.16, sag_dz if has_depth else 0.0, lat_dx
    )
    sagittal_lean_series = np.degrees(np.arctan2(sagittal_offset, np.maximum(dy_up, 1e-4)))
    trunk_lean_med = float(np.nanmedian(trunk_lean_total[w3])) if np.any(sho_ok[w3] & hip_ok[w3]) else 0.0
    sagittal_lean_med = float(np.nanmedian(sagittal_lean_series[w3])) if np.any(sho_ok[w3] & hip_ok[w3]) else 0.0
    lateral_lean_med = (
        float(np.nanmedian(lateral_lean_series[w3]))
        if np.any(coronal_ok[w3])
        else 0.0
    )

    # Forward head angle (ear/nose relative to mid-shoulder vs vertical)
    ear_ok = vis[:, L_EAR] | vis[:, R_EAR] | vis[:, NOSE]
    head_anchor = np.where(
        (vis[:, L_EAR] & vis[:, R_EAR])[:, None],
        0.5 * (xyz[:, L_EAR] + xyz[:, R_EAR]),
        np.where(
            vis[:, L_EAR][:, None],
            xyz[:, L_EAR],
            np.where(vis[:, R_EAR][:, None], xyz[:, R_EAR], xyz[:, NOSE]),
        ),
    )
    h_dx = np.where(coronal_span_ratio >= 0.16, head_anchor[:, 2] - mid_sho[:, 2] if has_depth else 0.0, head_anchor[:, 0] - mid_sho[:, 0])
    h_dy_up = -(head_anchor[:, 1] - mid_sho[:, 1])
    fha_series = np.degrees(np.arctan2(np.abs(h_dx), np.maximum(h_dy_up, 1e-4)))
    forward_head_med = float(np.nanmedian(fha_series[w3])) if np.any(ear_ok[w3] & sho_ok[w3]) else 0.0

    # Arm hang & carrying-bag heuristic
    wri_ok = vis[:, L_WRI] & vis[:, R_WRI]
    arm_hang_delta = (
        float(np.nanmedian(np.abs(norm_local[w3, L_WRI, 1] - norm_local[w3, R_WRI, 1])))
        if np.any(wri_ok[w3])
        else 0.0
    )
    l_elbow_deg = _joint_angle_deg(xyz[:, L_SHO], xyz[:, L_ELB], xyz[:, L_WRI])
    r_elbow_deg = _joint_angle_deg(xyz[:, R_SHO], xyz[:, R_ELB], xyz[:, R_WRI])
    elbow_asym = (
        float(np.nanmedian(np.abs(l_elbow_deg[w3] - r_elbow_deg[w3])))
        if np.any(np.isfinite(l_elbow_deg[w3]) & np.isfinite(r_elbow_deg[w3]))
        else 0.0
    )
    carrying_load_suspected = bool(
        (sensor_context or {}).get("carrying_load")
        or (arm_hang_delta > 0.18 and elbow_asym > 20.0)
    )

    # Bilateral knee angle for crouched/bending posture
    l_knee_deg = _joint_angle_deg(xyz[:, L_HIP], xyz[:, L_KNE], xyz[:, L_ANK])
    r_knee_deg = _joint_angle_deg(xyz[:, R_HIP], xyz[:, R_KNE], xyz[:, R_ANK])
    knee_min_series = np.where(
        np.isfinite(l_knee_deg) & np.isfinite(r_knee_deg),
        0.5 * (l_knee_deg + r_knee_deg),
        np.where(np.isfinite(l_knee_deg), l_knee_deg, r_knee_deg),
    )
    knee_med = _safe_stat(np.nanmedian, knee_min_series[w3], 170.0)

    # 3. Gait cycle asymmetry (lower-body confidence gated on full window)
    ank_l_cov = float(np.mean(vis[:, L_ANK]))
    ank_r_cov = float(np.mean(vis[:, R_ANK]))
    lower_body_coverage = min(ank_l_cov, ank_r_cov)
    partial_lower_occluded = lower_body_coverage < 0.6

    l_ank_vel = np.linalg.norm(_nan_diff(norm_world[:, L_ANK, :2], t), axis=-1)
    r_ank_vel = np.linalg.norm(_nan_diff(norm_world[:, R_ANK, :2], t), axis=-1)
    hip_vel = np.linalg.norm(_nan_diff(mid_hip[:, :2] / torso_scale, t), axis=-1)
    hip_speed_med = _safe_stat(np.nanmedian, hip_vel[w3], 0.0)

    # Arm-swing symmetry amplitude ratio (min/max)
    wri_l_amp = _safe_stat(np.nanstd, norm_local[:, L_WRI, 0], 0.0) + _safe_stat(
        np.nanstd, norm_local[:, L_WRI, 1], 0.0
    )
    wri_r_amp = _safe_stat(np.nanstd, norm_local[:, R_WRI, 0], 0.0) + _safe_stat(
        np.nanstd, norm_local[:, R_WRI, 1], 0.0
    )
    if max(wri_l_amp, wri_r_amp) > 0.02:
        arm_swing_symmetry = round(min(wri_l_amp, wri_r_amp) / max(wri_l_amp, wri_r_amp), 4)
    else:
        arm_swing_symmetry = None

    gait_available = False
    stance_pct_l = None
    stance_pct_r = None
    stance_ratio_lr = None
    double_support_pct = None
    stride_length_ratio = None
    mid_swing_clearance = None
    cadence_spm = None
    freezing_duration_s = 0.0

    if not partial_lower_occluded and win_dur >= 1.5:
        max_ank_p90 = max(
            _safe_stat(np.nanpercentile, l_ank_vel, 0.0, 90),
            _safe_stat(np.nanpercentile, r_ank_vel, 0.0, 90),
        )
        vel_thresh = max(
            THRESHOLDS["stance_vel_thresh_tps"],
            min(0.45, 0.35 * max_ank_p90),
        )
        valid_walk = np.isfinite(l_ank_vel) & np.isfinite(r_ank_vel)
        l_swing_mask = valid_walk & (l_ank_vel > vel_thresh)
        r_swing_mask = valid_walk & (r_ank_vel > vel_thresh)
        l_bouts = [
            (a, b)
            for a, b in _contiguous_runs(l_swing_mask)
            if t[b] - t[a] >= 0.14
            and float(np.linalg.norm(norm_world[b, L_ANK, :2] - norm_world[a, L_ANK, :2])) >= 0.08
        ]
        r_bouts = [
            (a, b)
            for a, b in _contiguous_runs(r_swing_mask)
            if t[b] - t[a] >= 0.14
            and float(np.linalg.norm(norm_world[b, R_ANK, :2] - norm_world[a, R_ANK, :2])) >= 0.08
        ]

        # Freezing-of-gait check: sustained drop in pelvis progression mid-session
        if _safe_stat(np.nanpercentile, hip_vel, 0.0, 85) >= THRESHOLDS["walk_speed_thresh_tps"]:
            freeze_mask = np.isfinite(hip_vel) & (hip_vel <= THRESHOLDS["freeze_vel_thresh_tps"])
            for fa, fb in _contiguous_runs(freeze_mask):
                if fa > 0 and fb < t.size - 1:
                    freezing_duration_s = max(freezing_duration_s, float(t[fb] - t[fa]))

        if len(l_bouts) >= 2 and len(r_bouts) >= 2:
            gait_available = True
            start_idx = min(l_bouts[0][0], r_bouts[0][0])
            end_idx = max(l_bouts[-1][1], r_bouts[-1][1]) + 1
            sub_valid = valid_walk[start_idx:end_idx]
            l_st = ~l_swing_mask[start_idx:end_idx][sub_valid]
            r_st = ~r_swing_mask[start_idx:end_idx][sub_valid]
            stance_pct_l = float(np.mean(l_st) * 100.0)
            stance_pct_r = float(np.mean(r_st) * 100.0)
            stance_ratio_lr = float(stance_pct_l / max(stance_pct_r, 1.0))
            double_support_pct = float(np.mean(l_st & r_st) * 100.0)

            l_strides = [
                float(np.linalg.norm(norm_world[b, L_ANK, :2] - norm_world[a, L_ANK, :2]))
                for a, b in l_bouts
            ]
            r_strides = [
                float(np.linalg.norm(norm_world[b, R_ANK, :2] - norm_world[a, R_ANK, :2]))
                for a, b in r_bouts
            ]
            mean_sl = float(np.mean(l_strides))
            mean_sr = float(np.mean(r_strides))
            stride_length_ratio = float(
                max(mean_sl, mean_sr) / max(min(mean_sl, mean_sr), 1e-4)
            )

            # Vertical ankle clearance during swing relative to ipsilateral stance baseline
            clearances = []
            for ank_idx, mask_sw, bouts in [
                (L_ANK, l_swing_mask, l_bouts),
                (R_ANK, r_swing_mask, r_bouts),
            ]:
                st_y = norm_world[~mask_sw & vis[:, ank_idx], ank_idx, 1]
                if st_y.size:
                    floor_y = float(np.nanpercentile(st_y, 75))
                    for a, b in bouts:
                        swing_y = norm_world[a : b + 1, ank_idx, 1]
                        if np.any(np.isfinite(swing_y)):
                            clearances.append(max(0.0, floor_y - float(np.nanmin(swing_y))))
            mid_swing_clearance = float(np.median(clearances)) if clearances else 0.0

            active_dur = max(float(t[end_idx - 1] - t[start_idx]), 1e-3)
            cadence_spm = float((len(l_bouts) + len(r_bouts)) * 60.0 / active_dur)

    # 4. Acute kinematics: fall velocity, impact acceleration, immobility, jerk
    # Use +Y upward elevation = -norm_world_y so downward fall -> negative vertical velocity
    hip_y_up = -mid_hip[:, 1] / torso_scale
    hip_vy = _nan_diff(hip_y_up, t)
    hip_ay = _nan_diff(hip_vy, t)
    hip_drop_vel = float(np.nanmin(hip_vy)) if np.any(np.isfinite(hip_vy)) else 0.0
    hip_impact_accel = float(np.nanmax(np.abs(hip_ay))) if np.any(np.isfinite(hip_ay)) else 0.0

    min_bbox_ratio = float(np.nanmin(aspect)) if np.any(np.isfinite(aspect)) else 2.5
    max_aspect_drop_rate = (
        float(np.nanmin(aspect_vel)) if np.any(np.isfinite(aspect_vel)) else 0.0
    )
    max_trunk_lean = (
        float(np.nanmax(trunk_lean_total))
        if np.any(np.isfinite(trunk_lean_total))
        else 0.0
    )

    # Post-impact / collapsed immobility timer
    frame_disp = np.linalg.norm(np.diff(norm_world, axis=0), axis=-1)
    max_joint_disp = np.array(
        [_safe_stat(np.nanpercentile, row, np.inf, 90) for row in frame_disp],
        dtype=np.float64,
    )
    trailing_immobile = np.concatenate(([True], max_joint_disp <= THRESHOLDS["immobility_disp_torso"]))
    low_or_horizontal = (trunk_lean_total >= THRESHOLDS["fall_horizontal_lean_deg"]) | (
        aspect <= THRESHOLDS["fall_bbox_ratio"]
    )
    immobile_fall_mask = trailing_immobile & low_or_horizontal
    post_impact_immobility_s = 0.0
    runs = _contiguous_runs(immobile_fall_mask)
    if runs and runs[-1][1] == t.size - 1:
        post_impact_immobility_s = float(t[runs[-1][1]] - t[runs[-1][0]])
    else:
        for ra, rb in runs:
            post_impact_immobility_s = max(post_impact_immobility_s, float(t[rb] - t[ra]))

    # 3rd-derivative joint jerk on upper limbs and torso (smoothed to reject 30Hz jitter)
    jerk_joints = np.array([NOSE, L_SHO, R_SHO, L_ELB, R_ELB, L_WRI, R_WRI])
    smoothed_j = _smooth5(norm_world[:, jerk_joints, :2])
    v_j = _nan_diff(smoothed_j, t)
    a_j = _nan_diff(v_j, t)
    j_j = _nan_diff(a_j, t)
    j_mag = np.linalg.norm(j_j, axis=-1)
    # Require >= 6 valid steps and ignore filter-padding boundary artifacts
    peak_joint_jerk = 0.0
    if j_mag.shape[0] >= 8:
        body_j = j_mag[3:-3]
        finite_j = body_j[np.isfinite(body_j)]
        if finite_j.size:
            peak_joint_jerk = float(np.nanpercentile(finite_j, 95))

    # Windowed velocity & jerk summaries for 1s and 5s horizons
    hip_vy_1s = float(np.nanmin(hip_vy[w1])) if np.any(np.isfinite(hip_vy[w1])) else 0.0
    hip_speed_5s = float(np.nanmedian(hip_vel[w5])) if np.any(np.isfinite(hip_vel[w5])) else 0.0

    # Composite liveness score (respects missing depth channel on 2D inputs, protects collapsed live bodies)
    motion_component = min(1.0, (rigidity_residual / 0.012) * 0.6 + (micro_sway_entropy / 0.6) * 0.4)
    depth_component = min(1.0, depth_span / 0.12) if has_depth else 0.65
    liveness_score = float(np.clip(0.65 * motion_component + 0.35 * depth_component, 0.0, 1.0))

    # Collapse protection: a person lying horizontally after a drop or with 3D body depth > planar photo
    prior_dynamic_fall = bool(
        hip_drop_vel <= THRESHOLDS["fall_drop_vel_tps"]
        or (has_depth and depth_span >= 0.06 and bool(np.any(low_or_horizontal)))
    )
    if prior_dynamic_fall:
        liveness_score = max(liveness_score, 0.72)
    elif rigidity_residual < THRESHOLDS["static_local_std"] and (
        not has_depth or depth_span < THRESHOLDS["flat_depth_span"] * 2.0
    ):
        liveness_score = min(liveness_score, 0.35)

    return {
        "window_seconds": round(win_dur, 4),
        "has_depth": has_depth,
        "micro_sway_variance": round(micro_sway_var, 8),
        "micro_sway_entropy": round(micro_sway_entropy, 4),
        "rigidity_residual": round(rigidity_residual, 6),
        "depth_non_planarity": round(depth_span, 6),
        "liveness_score": round(liveness_score, 4),
        "shoulder_roll_deg": round(sh_roll_med, 3),
        "pelvic_obliquity_deg": round(hip_roll_med, 3),
        "shoulder_hip_divergence_deg": round(divergence, 3),
        "sagittal_trunk_lean_deg": round(sagittal_lean_med, 3),
        "lateral_trunk_lean_deg": round(lateral_lean_med, 3),
        "trunk_lean_total_deg": round(trunk_lean_med, 3),
        "max_trunk_lean_deg": round(max_trunk_lean, 3),
        "forward_head_angle_deg": round(forward_head_med, 3),
        "arm_hang_height_delta": round(arm_hang_delta, 4),
        "carrying_load_suspected": carrying_load_suspected,
        "knee_angle_deg": round(knee_med, 2),
        "gait_available": gait_available,
        "lower_body_coverage": round(lower_body_coverage, 4),
        "partial_lower_body_occluded": partial_lower_occluded,
        "stance_pct_l": round(stance_pct_l, 2) if stance_pct_l is not None else None,
        "stance_pct_r": round(stance_pct_r, 2) if stance_pct_r is not None else None,
        "stance_ratio_lr": round(stance_ratio_lr, 4) if stance_ratio_lr is not None else None,
        "double_support_pct": round(double_support_pct, 2) if double_support_pct is not None else None,
        "stride_length_ratio": round(stride_length_ratio, 4) if stride_length_ratio is not None else None,
        "mid_swing_clearance": round(mid_swing_clearance, 4) if mid_swing_clearance is not None else None,
        "cadence_spm": round(cadence_spm, 2) if cadence_spm is not None else None,
        "arm_swing_symmetry": arm_swing_symmetry,
        "freezing_duration_s": round(freezing_duration_s, 3),
        "hip_speed_med_tps": round(hip_speed_med, 4),
        "hip_speed_5s_tps": round(hip_speed_5s, 4),
        "hip_drop_velocity": round(hip_drop_vel, 4),
        "hip_drop_velocity_1s": round(hip_vy_1s, 4),
        "hip_impact_accel": round(hip_impact_accel, 4),
        "min_bbox_aspect_ratio": round(min_bbox_ratio, 4),
        "max_aspect_drop_rate": round(max_aspect_drop_rate, 4),
        "post_impact_immobility_s": round(post_impact_immobility_s, 3),
        "peak_joint_jerk": round(peak_joint_jerk, 3),
    }


def classify_axes(
    features: dict[str, Any],
    *,
    proximity: MultiPersonProximity | None = None,
    stage3b_anomaly_logit: float | None = None,
    artifact_type_hint: str | None = None,
) -> dict[str, Any]:
    """Classify orthogonal Liveness, Posture, Gait, Action, and Risk attributes.

    Crucial Bias & Safety Separation: postural asymmetries (stooped, tilted,
    shoulder asymmetric) and gait impairments (limping, shuffling, freezing)
    without acute fall/aggression never trigger HIGH_VERIFY or CRITICAL_ALERT.
    """
    is_live = bool(features["liveness_score"] >= THRESHOLDS["min_liveness_score"])
    if not is_live:
        return {
            "liveness": {
                "is_live": False,
                "liveness_score": features["liveness_score"],
                "artifact_type": artifact_type_hint or "static_cutout",
            },
            "posture_profile": "neutral_upright",
            "gait_profile": "stationary",
            "action_state": "standing_idle",
            "risk_tier": "NONE",
            "trigger_stage3b": False,
            "notes": ["Non-live or rigid spoof signature detected; alerts suppressed"],
        }

    notes: list[str] = []

    # 1. Posture profile axis
    carry_guard = bool(features["carrying_load_suspected"])
    div_thresh = (
        THRESHOLDS["carrying_shoulder_divergence_deg"]
        if carry_guard
        else THRESHOLDS["shoulder_hip_divergence_deg"]
    )
    if (
        features["knee_angle_deg"] <= THRESHOLDS["crouch_knee_deg"]
        and features["max_trunk_lean_deg"] < THRESHOLDS["fall_horizontal_lean_deg"]
    ):
        posture_profile = "crouched_bending"
    elif (
        features["sagittal_trunk_lean_deg"] >= THRESHOLDS["forward_stoop_deg"]
        or features["forward_head_angle_deg"] >= THRESHOLDS["forward_head_deg"]
    ):
        posture_profile = "forward_stooped"
    elif features["lateral_trunk_lean_deg"] >= THRESHOLDS["lateral_lean_deg"]:
        posture_profile = "lateral_tilt"
    elif features["shoulder_hip_divergence_deg"] >= div_thresh:
        posture_profile = "shoulder_asymmetric"
    else:
        posture_profile = "neutral_upright"

    if carry_guard and posture_profile == "neutral_upright":
        notes.append("Carrying-bag load asymmetry tolerated without scoliosis alert")

    # 2. Gait profile axis (strictly confidence-gated on lower-body visibility)
    if features["partial_lower_body_occluded"]:
        gait_profile = "stationary"
        notes.append("Lower body occluded; gait metrics suppressed")
    elif not features["gait_available"]:
        gait_profile = "stationary"
    elif features["freezing_duration_s"] >= THRESHOLDS["freeze_min_duration_s"]:
        gait_profile = "freezing_pause"
    elif (
        features["mid_swing_clearance"] is not None
        and features["mid_swing_clearance"] < THRESHOLDS["shuffling_clearance_torso"]
        and (features["cadence_spm"] or 0.0) >= 60.0
    ):
        gait_profile = "shuffling_short_stride"
    else:
        st_l = features["stance_pct_l"] or 0.0
        st_r = features["stance_pct_r"] or 0.0
        st_asym = max(st_l, st_r) / max(min(st_l, st_r), 1.0)
        stride_ratio = features["stride_length_ratio"] or 1.0
        if (
            max(st_l, st_r) >= THRESHOLDS["prolonged_stance_pct"]
            or st_asym >= THRESHOLDS["stance_asymmetry_ratio"]
            or stride_ratio >= THRESHOLDS["stride_asymmetry_ratio"]
        ):
            gait_profile = "limping_asymmetric"
        else:
            gait_profile = "symmetrical"

    # 3. Acute action state & orthogonal risk tier
    fall_kinematics = (
        features["hip_drop_velocity"] <= THRESHOLDS["fall_drop_vel_tps"]
        or (
            features["max_trunk_lean_deg"] >= THRESHOLDS["fall_horizontal_lean_deg"]
            and features["min_bbox_aspect_ratio"] <= THRESHOLDS["fall_bbox_ratio"]
        )
    )
    prolonged_still = (
        features["post_impact_immobility_s"] >= THRESHOLDS["immobility_alert_s"]
    )
    erratic_motion = features["peak_joint_jerk"] >= THRESHOLDS["erratic_jerk_tps3"]
    aggressive = bool(
        (proximity is not None and proximity.close_interaction and erratic_motion)
        or (stage3b_anomaly_logit is not None and stage3b_anomaly_logit >= 0.7)
    )

    trigger_stage3b = False
    if prolonged_still:
        action_state = "prolonged_inactivity"
        risk_tier = "CRITICAL_ALERT"
    elif fall_kinematics and features["max_trunk_lean_deg"] >= THRESHOLDS["fall_horizontal_lean_deg"]:
        action_state = "fall_impact_ground"
        risk_tier = "CRITICAL_ALERT"
    elif fall_kinematics:
        action_state = "fall_descent"
        risk_tier = "CRITICAL_ALERT"
    elif aggressive:
        action_state = "aggressive_interaction"
        risk_tier = "HIGH_VERIFY"
        trigger_stage3b = True
    elif erratic_motion:
        action_state = "erratic_high_jerk"
        risk_tier = "HIGH_VERIFY"
        trigger_stage3b = True
    elif gait_profile != "stationary":
        action_state = "normal_walk"
        risk_tier = (
            "ASSISTIVE_CHECK"
            if gait_profile in {"limping_asymmetric", "shuffling_short_stride", "freezing_pause"}
            else (
                "INFO_ERGONOMIC"
                if posture_profile in {"forward_stooped", "lateral_tilt", "shoulder_asymmetric"}
                else "NONE"
            )
        )
    else:
        action_state = (
            "normal_work_adl"
            if posture_profile == "crouched_bending" or features["hip_speed_med_tps"] >= 0.08
            else "standing_idle"
        )
        risk_tier = (
            "INFO_ERGONOMIC"
            if posture_profile in {"forward_stooped", "lateral_tilt", "shoulder_asymmetric"}
            else "NONE"
        )

    return {
        "liveness": {
            "is_live": True,
            "liveness_score": features["liveness_score"],
            "artifact_type": None,
        },
        "posture_profile": posture_profile,
        "gait_profile": gait_profile,
        "action_state": action_state,
        "risk_tier": risk_tier,
        "trigger_stage3b": trigger_stage3b,
        "notes": notes,
    }
