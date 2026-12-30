"""Dataset harmonization, keypoint mapping matrix, and NaN-safe sequence conversion."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

import numpy as np

SkeletonFormat = Literal["mediapipe_33", "coco_17", "halpe_26", "ntu_25", "smpl_24"]
CoordinateSystem = Literal["image_top_left", "world_y_up"]

MEDIAPIPE_33_LANDMARKS: tuple[str, ...] = (
    "nose",
    "left_eye_inner",
    "left_eye",
    "left_eye_outer",
    "right_eye_inner",
    "right_eye",
    "right_eye_outer",
    "left_ear",
    "right_ear",
    "mouth_left",
    "mouth_right",
    "left_shoulder",
    "right_shoulder",
    "left_elbow",
    "right_elbow",
    "left_wrist",
    "right_wrist",
    "left_pinky",
    "right_pinky",
    "left_index",
    "right_index",
    "left_thumb",
    "right_thumb",
    "left_hip",
    "right_hip",
    "left_knee",
    "right_knee",
    "left_ankle",
    "right_ankle",
    "left_heel",
    "right_heel",
    "left_foot_index",
    "right_foot_index",
)

FORMAT_JOINT_COUNTS: dict[SkeletonFormat, int] = {
    "mediapipe_33": 33,
    "coco_17": 17,
    "halpe_26": 26,
    "ntu_25": 25,
    "smpl_24": 24,
}


@dataclass(frozen=True)
class JointMappingSpec:
    """Mapping from one source joint index to a canonical MediaPipe-33 index."""

    source_idx: int
    source_name: str
    target_idx: int
    target_name: str
    confidence_scale: float = 1.0
    note: str = ""


# Exact anatomical correspondence tables across the five supported skeleton schemas.
COCO_17_TO_MP33: tuple[JointMappingSpec, ...] = (
    JointMappingSpec(0, "nose", 0, "nose"),
    JointMappingSpec(1, "left_eye", 2, "left_eye"),
    JointMappingSpec(2, "right_eye", 5, "right_eye"),
    JointMappingSpec(3, "left_ear", 7, "left_ear"),
    JointMappingSpec(4, "right_ear", 8, "right_ear"),
    JointMappingSpec(5, "left_shoulder", 11, "left_shoulder"),
    JointMappingSpec(6, "right_shoulder", 12, "right_shoulder"),
    JointMappingSpec(7, "left_elbow", 13, "left_elbow"),
    JointMappingSpec(8, "right_elbow", 14, "right_elbow"),
    JointMappingSpec(9, "left_wrist", 15, "left_wrist"),
    JointMappingSpec(10, "right_wrist", 16, "right_wrist"),
    JointMappingSpec(11, "left_hip", 23, "left_hip"),
    JointMappingSpec(12, "right_hip", 24, "right_hip"),
    JointMappingSpec(13, "left_knee", 25, "left_knee"),
    JointMappingSpec(14, "right_knee", 26, "right_knee"),
    JointMappingSpec(15, "left_ankle", 27, "left_ankle"),
    JointMappingSpec(16, "right_ankle", 28, "right_ankle"),
)

HALPE_26_TO_MP33: tuple[JointMappingSpec, ...] = COCO_17_TO_MP33 + (
    JointMappingSpec(20, "left_big_toe", 31, "left_foot_index"),
    JointMappingSpec(21, "right_big_toe", 32, "right_foot_index"),
    JointMappingSpec(24, "left_heel", 29, "left_heel"),
    JointMappingSpec(25, "right_heel", 30, "right_heel"),
)

NTU_25_TO_MP33: tuple[JointMappingSpec, ...] = (
    JointMappingSpec(3, "Head", 0, "nose", 0.85, "Head center proxy for nose"),
    JointMappingSpec(4, "ShoulderLeft", 11, "left_shoulder"),
    JointMappingSpec(5, "ElbowLeft", 13, "left_elbow"),
    JointMappingSpec(6, "WristLeft", 15, "left_wrist"),
    JointMappingSpec(21, "HandTipLeft", 19, "left_index", 0.9),
    JointMappingSpec(22, "ThumbLeft", 21, "left_thumb", 0.9),
    JointMappingSpec(8, "ShoulderRight", 12, "right_shoulder"),
    JointMappingSpec(9, "ElbowRight", 14, "right_elbow"),
    JointMappingSpec(10, "WristRight", 16, "right_wrist"),
    JointMappingSpec(23, "HandTipRight", 20, "right_index", 0.9),
    JointMappingSpec(24, "ThumbRight", 22, "right_thumb", 0.9),
    JointMappingSpec(12, "HipLeft", 23, "left_hip"),
    JointMappingSpec(13, "KneeLeft", 25, "left_knee"),
    JointMappingSpec(14, "AnkleLeft", 27, "left_ankle"),
    JointMappingSpec(15, "FootLeft", 31, "left_foot_index", 0.9),
    JointMappingSpec(16, "HipRight", 24, "right_hip"),
    JointMappingSpec(17, "KneeRight", 26, "right_knee"),
    JointMappingSpec(18, "AnkleRight", 28, "right_ankle"),
    JointMappingSpec(19, "FootRight", 32, "right_foot_index", 0.9),
)

SMPL_24_TO_MP33: tuple[JointMappingSpec, ...] = (
    JointMappingSpec(15, "Head", 0, "nose", 0.85, "SMPL head joint proxy for nose"),
    JointMappingSpec(16, "L_Shoulder", 11, "left_shoulder"),
    JointMappingSpec(17, "R_Shoulder", 12, "right_shoulder"),
    JointMappingSpec(18, "L_Elbow", 13, "left_elbow"),
    JointMappingSpec(19, "R_Elbow", 14, "right_elbow"),
    JointMappingSpec(20, "L_Wrist", 15, "left_wrist"),
    JointMappingSpec(21, "R_Wrist", 16, "right_wrist"),
    JointMappingSpec(22, "L_Hand", 19, "left_index", 0.85, "SMPL hand center proxy"),
    JointMappingSpec(23, "R_Hand", 20, "right_index", 0.85, "SMPL hand center proxy"),
    JointMappingSpec(1, "L_Hip", 23, "left_hip"),
    JointMappingSpec(2, "R_Hip", 24, "right_hip"),
    JointMappingSpec(4, "L_Knee", 25, "left_knee"),
    JointMappingSpec(5, "R_Knee", 26, "right_knee"),
    JointMappingSpec(7, "L_Ankle", 27, "left_ankle"),
    JointMappingSpec(8, "R_Ankle", 28, "right_ankle"),
    JointMappingSpec(10, "L_Foot", 31, "left_foot_index", 0.9),
    JointMappingSpec(11, "R_Foot", 32, "right_foot_index", 0.9),
)

FORMAT_MAPPINGS: dict[SkeletonFormat, tuple[JointMappingSpec, ...]] = {
    "mediapipe_33": tuple(
        JointMappingSpec(i, name, i, name)
        for i, name in enumerate(MEDIAPIPE_33_LANDMARKS)
    ),
    "coco_17": COCO_17_TO_MP33,
    "halpe_26": HALPE_26_TO_MP33,
    "ntu_25": NTU_25_TO_MP33,
    "smpl_24": SMPL_24_TO_MP33,
}


@dataclass(frozen=True)
class HarmonizedSequence:
    """Canonical (T, 33, 4) sequence with explicit observed and interpolated masks."""

    keypoints_33: np.ndarray  # shape (T, 33, 4): [x, y, z, visibility]
    observed_mask: np.ndarray  # bool (T, 33): true when directly measured
    interpolated_mask: np.ndarray  # bool (T, 33): true when bounded-gap filled
    source_format: SkeletonFormat
    coordinate_system: str


@dataclass(frozen=True)
class DatasetRegistryEntry:
    """License, format, and clinical-isolation metadata for external sources."""

    key: str
    url: str
    skeleton_formats: tuple[SkeletonFormat, ...]
    license_tier: str
    access_terms: str
    role_in_research: str
    clinical_allowed: bool = False


DATASET_CATALOG: tuple[DatasetRegistryEntry, ...] = (
    DatasetRegistryEntry(
        key="GAVD",
        url="https://github.com/Rahmyyy/GAVD",
        skeleton_formats=("mediapipe_33", "coco_17"),
        license_tier="noncommercial_research_only",
        access_terms="Annotations on GitHub; independent YouTube clip fetching subject to video terms",
        role_in_research="Gait pathology taxonomy & abnormal/normal gait benchmarks",
    ),
    DatasetRegistryEntry(
        key="CARE-PD",
        url="https://github.com/TaatiTeam/CARE-PD",
        skeleton_formats=("smpl_24",),
        license_tier="noncommercial_research_only",
        access_terms="CC BY-NC 4.0 via Dataverse or Hugging Face (vida-adl/CARE-PD)",
        role_in_research="Multi-site 3D SMPL pathological gait, freezing-of-gait, UPDRS gait benchmarks",
    ),
    DatasetRegistryEntry(
        key="Scoliosis1K",
        url="https://zhouzi180.github.io/Scoliosis1K/",
        skeleton_formats=("coco_17", "halpe_26"),
        license_tier="academic_agreement_required",
        access_terms="Academic release requiring signed dataset agreement",
        role_in_research="Spinal/postural asymmetry benchmarks (Cobb-angle stratified)",
    ),
    DatasetRegistryEntry(
        key="PhysioNet-MultiGait",
        url="https://physionet.org/content/multi-gait-posture/",
        skeleton_formats=("mediapipe_33",),
        license_tier="academic_agreement_required",
        access_terms="PhysioNet credentialed/attributed academic access",
        role_in_research="Slow motor-impaired walking speeds (0.3/0.5/0.7 m/s) & depth calibration",
    ),
    DatasetRegistryEntry(
        key="UP-Fall-3D-Skeletons",
        url="https://github.com/Tresor-Koffi/3D_skeletons-UP-Fall-Dataset",
        skeleton_formats=("mediapipe_33",),
        license_tier="noncommercial_research_only",
        access_terms="33 MediaPipe BlazePose landmarks + impact CSVs on GitHub/Zenodo 12773013",
        role_in_research="Falls vs. normal ADLs benchmark in MediaPipe-33 schema",
    ),
    DatasetRegistryEntry(
        key="UR-Fall",
        url="https://fenix.ur.edu.pl/mkepski/ds/uf.html",
        skeleton_formats=("mediapipe_33", "coco_17"),
        license_tier="noncommercial_research_only",
        access_terms="CC BY-NC-SA 4.0 academic fall & ADL RGB/depth sequences",
        role_in_research="Depth planarity + acute fall descent and post-fall immobility evaluation",
    ),
    DatasetRegistryEntry(
        key="UCF-Crime",
        url="https://www.crcv.ucf.edu/projects/real-world/",
        skeleton_formats=("coco_17",),
        license_tier="noncommercial_research_only",
        access_terms="Research anomaly clips; excluded from clinical StrideGuard scoring",
        role_in_research="Stage 3B ambiguous high-energy / erratic action verification only",
    ),
    DatasetRegistryEntry(
        key="ShanghaiTech-Campus",
        url="https://svip-lab.github.io/dataset/campus_dataset.html",
        skeleton_formats=("coco_17",),
        license_tier="noncommercial_research_only",
        access_terms="Academic campus surveillance anomaly dataset",
        role_in_research="Hard negative background & erratic action verification",
    ),
    DatasetRegistryEntry(
        key="Ano-AAD",
        url="https://www.kaggle.com/datasets/sayantanroy10121999/anomalous-action-detection-dataset",
        skeleton_formats=("coco_17",),
        license_tier="noncommercial_research_only",
        access_terms="Kaggle dataset subject to upstream license check prior to distribution",
        role_in_research="Normal ADL vs. anomalous motion verification",
    ),
    DatasetRegistryEntry(
        key="NTU-RGBD-120",
        url="https://rose1.ntu.edu.sg/dataset/actionRecognition/",
        skeleton_formats=("ntu_25",),
        license_tier="academic_agreement_required",
        access_terms="ROSE Lab academic noncommercial portal approval required",
        role_in_research="Cross-view 3D skeleton pretraining (Kinect NTU-25 mapping)",
    ),
)


def _pad_channels(arr: np.ndarray) -> np.ndarray:
    """Ensure input (T, J, C) has 4 channels [x, y, z, visibility] cleanly."""
    if arr.ndim != 3:
        raise ValueError(f"Expected 3D sequence (T, J, C), got shape {arr.shape}")
    t, j, c = arr.shape
    out = np.zeros((t, j, 4), dtype=np.float64)
    if c == 2:
        out[:, :, :2] = arr
        valid = np.isfinite(arr[:, :, 0]) & np.isfinite(arr[:, :, 1])
        out[:, :, 3] = np.where(valid, 1.0, 0.0)
    elif c == 3:
        out[:, :, :2] = arr[:, :, :2]
        # Heuristic: 2D+conf sources (COCO/Halpe) pass confidence in [0,1] as col 2 when z omitted;
        # callers with true 3D coordinates pass 4 channels [x, y, z, visibility].
        finite_c2 = arr[:, :, 2][np.isfinite(arr[:, :, 2])]
        if finite_c2.size and np.all((finite_c2 >= 0.0) & (finite_c2 <= 1.0)):
            out[:, :, 3] = np.nan_to_num(arr[:, :, 2], nan=0.0)
        else:
            out[:, :, 2] = arr[:, :, 2]
            valid = np.all(np.isfinite(arr), axis=-1)
            out[:, :, 3] = np.where(valid, 1.0, 0.0)
    elif c == 4:
        out[:] = arr
    else:
        raise ValueError(f"Expected C in {{2, 3, 4}}, got {c}")
    return out


def harmonize_sequence(
    points: np.ndarray,
    source_format: SkeletonFormat,
    *,
    timestamps: np.ndarray | None = None,
    coordinate_system: CoordinateSystem = "image_top_left",
    min_visibility: float = 0.25,
    max_interp_gap_s: float = 0.4,
    z_is_confidence: bool | None = None,
) -> HarmonizedSequence:
    """Map COCO-17, Halpe-26, NTU-25, SMPL-24, or MediaPipe-33 into canonical (T, 33, 4).

    Unmapped anatomical landmarks stay NaN with visibility=0.0 and observed_mask=False.
    Leading, trailing, and long (>max_interp_gap_s) occlusions are NEVER extrapolated.
    """
    if source_format not in FORMAT_MAPPINGS:
        raise ValueError(f"Unsupported source_format: {source_format}")

    raw = np.asarray(points, dtype=np.float64)
    expected_joints = FORMAT_JOINT_COUNTS[source_format]
    if raw.ndim != 3 or raw.shape[1] != expected_joints:
        raise ValueError(
            f"{source_format} expects shape (T, {expected_joints}, C), got {raw.shape}"
        )

    t_steps = raw.shape[0]
    if t_steps == 0:
        raise ValueError("Sequence cannot be empty")

    if timestamps is None:
        t = np.arange(t_steps, dtype=np.float64) / 30.0
    else:
        t = np.asarray(timestamps, dtype=np.float64)
        if t.shape != (t_steps,) or not np.all(np.isfinite(t)):
            raise ValueError("timestamps must be finite 1D array matching sequence length")
        if t_steps > 1 and np.any(np.diff(t) <= 0):
            raise ValueError("timestamps must be strictly increasing")

    if z_is_confidence is True and raw.shape[2] == 3:
        src = np.zeros((t_steps, expected_joints, 4), dtype=np.float64)
        src[:, :, :2] = raw[:, :, :2]
        src[:, :, 3] = np.nan_to_num(raw[:, :, 2], nan=0.0)
    elif z_is_confidence is False and raw.shape[2] == 3:
        src = np.zeros((t_steps, expected_joints, 4), dtype=np.float64)
        src[:, :, :3] = raw[:, :, :3]
        valid = np.all(np.isfinite(raw), axis=-1)
        src[:, :, 3] = np.where(valid, 1.0, 0.0)
    else:
        src = _pad_channels(raw)

    canonical = np.full((t_steps, 33, 4), np.nan, dtype=np.float64)
    canonical[:, :, 3] = 0.0
    observed_mask = np.zeros((t_steps, 33), dtype=bool)
    interpolated_mask = np.zeros((t_steps, 33), dtype=bool)

    y_sign = -1.0 if coordinate_system == "world_y_up" else 1.0

    for spec in FORMAT_MAPPINGS[source_format]:
        joint = src[:, spec.source_idx, :].copy()
        finite_xyz = np.isfinite(joint[:, 0]) & np.isfinite(joint[:, 1])
        vis = np.where(
            finite_xyz & np.isfinite(joint[:, 3]),
            np.clip(joint[:, 3], 0.0, 1.0) * spec.confidence_scale,
            0.0,
        )
        valid = finite_xyz & (vis >= min_visibility)
        xyz = joint[:, :3].copy()
        xyz[:, 1] *= y_sign
        xyz[~np.isfinite(xyz[:, 2]), 2] = 0.0
        xyz[~valid] = np.nan
        vis[~valid] = 0.0

        canonical[:, spec.target_idx, :3] = xyz
        canonical[:, spec.target_idx, 3] = vis
        observed_mask[:, spec.target_idx] = valid

    # Bounded NaN-safe linear interpolation strictly across interior gaps <= max_interp_gap_s.
    if max_interp_gap_s > 0 and t_steps >= 3:
        for j in range(33):
            obs_idx = np.flatnonzero(observed_mask[:, j])
            if obs_idx.size < 2:
                continue
            for a, b in zip(obs_idx[:-1], obs_idx[1:], strict=True):
                if b - a <= 1:
                    continue
                gap_s = float(t[b] - t[a])
                if gap_s <= max_interp_gap_s:
                    gap_indices = np.arange(a + 1, b)
                    alpha = ((t[gap_indices] - t[a]) / gap_s)[:, None]
                    canonical[gap_indices, j, :3] = (
                        (1.0 - alpha) * canonical[a, j, :3]
                        + alpha * canonical[b, j, :3]
                    )
                    canonical[gap_indices, j, 3] = (
                        np.minimum(canonical[a, j, 3], canonical[b, j, 3]) * 0.85
                    )
                    interpolated_mask[gap_indices, j] = True

    return HarmonizedSequence(
        keypoints_33=canonical,
        observed_mask=observed_mask,
        interpolated_mask=interpolated_mask,
        source_format=source_format,
        coordinate_system=coordinate_system,
    )


def resample_canonical_sequence(
    seq: HarmonizedSequence,
    timestamps: np.ndarray,
    *,
    target_fps: float = 30.0,
) -> tuple[HarmonizedSequence, np.ndarray]:
    """Resample canonical landmarks to a uniform cadence without bridging gaps."""
    if target_fps <= 0:
        raise ValueError("target_fps must be positive")
    t = np.asarray(timestamps, dtype=np.float64)
    if t.shape != (seq.keypoints_33.shape[0],) or t.size < 2:
        raise ValueError("timestamps must match sequence length >= 2")
    if np.any(np.diff(t) <= 0):
        raise ValueError("timestamps must be strictly increasing")

    dt = 1.0 / target_fps
    out_t = np.arange(float(t[0]), float(t[-1]) + 1e-9, dt, dtype=np.float64)
    out_pts = np.full((out_t.size, 33, 4), np.nan, dtype=np.float64)
    out_pts[:, :, 3] = 0.0
    out_obs = np.zeros((out_t.size, 33), dtype=bool)
    out_interp = np.zeros((out_t.size, 33), dtype=bool)

    available = seq.observed_mask | seq.interpolated_mask
    for j in range(33):
        avail_j = available[:, j]
        if not np.any(avail_j):
            continue
        padded = np.concatenate(([False], avail_j, [False]))
        starts = np.flatnonzero(~padded[:-1] & padded[1:])
        ends = np.flatnonzero(padded[:-1] & ~padded[1:]) - 1
        for sa, sb in zip(starts.tolist(), ends.tolist(), strict=True):
            mask_out = (out_t >= t[sa] - 1e-9) & (out_t <= t[sb] + 1e-9)
            if not np.any(mask_out):
                continue
            src_t = t[sa : sb + 1]
            for ch in range(4):
                out_pts[mask_out, j, ch] = np.interp(
                    out_t[mask_out], src_t, seq.keypoints_33[sa : sb + 1, j, ch]
                )
            # Sample inherits interpolated status unless both bracketing inputs were directly observed
            idx_hi = np.clip(np.searchsorted(src_t, out_t[mask_out], side="left"), 0, len(src_t) - 1)
            idx_lo = np.maximum(0, idx_hi - 1)
            direct = (
                seq.observed_mask[sa + idx_lo, j] & seq.observed_mask[sa + idx_hi, j]
            )
            out_obs[mask_out, j] = direct
            out_interp[mask_out, j] = ~direct

    return (
        HarmonizedSequence(
            keypoints_33=out_pts,
            observed_mask=out_obs,
            interpolated_mask=out_interp,
            source_format=seq.source_format,
            coordinate_system=seq.coordinate_system,
        ),
        out_t,
    )


def mapping_matrix_markdown() -> str:
    """Render the exact programmatic keypoint mapping table across supported formats."""
    by_target: dict[int, dict[SkeletonFormat, str]] = {
        i: {} for i in range(len(MEDIAPIPE_33_LANDMARKS))
    }
    for fmt in ("coco_17", "halpe_26", "ntu_25", "smpl_24"):
        for spec in FORMAT_MAPPINGS[fmt]:
            label = f"{spec.source_idx}: {spec.source_name}"
            if spec.confidence_scale < 1.0:
                label += f" ({spec.confidence_scale:.2f}x)"
            by_target[spec.target_idx][fmt] = label

    header = "| MP-33 Idx | Canonical Name | COCO-17 | Halpe-26 | NTU-25 | SMPL-24 |\n|---|---|---|---|---|---|"
    rows = [header]
    for idx, name in enumerate(MEDIAPIPE_33_LANDMARKS):
        row = by_target[idx]
        if not row:
            continue
        rows.append(
            f"| {idx} | `{name}` | {row.get('coco_17', '—')} | "
            f"{row.get('halpe_26', '—')} | {row.get('ntu_25', '—')} | {row.get('smpl_24', '—')} |"
        )
    return "\n".join(rows)
