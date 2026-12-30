"""Schema loading and orthogonal safety validation for presence annotations."""

from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
SCHEMA_PATH = HERE / "schema.json"
SAMPLES_PATH = HERE / "sample_annotations.jsonl"

LICENSE_TIERS = frozenset(
    {
        "permissive_commercial",
        "noncommercial_research_only",
        "academic_agreement_required",
        "synthetic_negative",
    }
)
SPLITS = frozenset({"train", "validation", "test", "external"})
CAMERA_VIEWS = frozenset(
    {
        "eye_level_frontal",
        "eye_level_lateral",
        "eye_level_oblique",
        "elevated_overview",
    }
)
POSTURE_PROFILES = frozenset(
    {
        "neutral_upright",
        "forward_stooped",
        "lateral_tilt",
        "shoulder_asymmetric",
        "crouched_bending",
    }
)
GAIT_PROFILES = frozenset(
    {
        "symmetrical",
        "limping_asymmetric",
        "shuffling_short_stride",
        "freezing_pause",
        "stationary",
    }
)
ACTION_STATES = frozenset(
    {
        "standing_idle",
        "normal_walk",
        "normal_work_adl",
        "fall_descent",
        "fall_impact_ground",
        "prolonged_inactivity",
        "erratic_high_jerk",
        "aggressive_interaction",
    }
)
ACUTE_FALL_STATES = frozenset(
    {"fall_descent", "fall_impact_ground", "prolonged_inactivity"}
)
ERRATIC_ACTION_STATES = frozenset({"erratic_high_jerk", "aggressive_interaction"})
RISK_TIERS = frozenset(
    {
        "NONE",
        "INFO_ERGONOMIC",
        "ASSISTIVE_CHECK",
        "HIGH_VERIFY",
        "CRITICAL_ALERT",
    }
)
ARTIFACT_TYPES = frozenset(
    {"printed_photo", "mannequin", "screen_replay", "static_cutout"}
)
NON_ACUTE_RISK_TIERS = frozenset({"NONE", "INFO_ERGONOMIC", "ASSISTIVE_CHECK"})

FORBIDDEN_DEMOGRAPHIC_KEYS = frozenset(
    {"age", "age_group", "sex", "gender", "race", "ethnicity", "demographic"}
)
SUBJECT_HASH_RE = re.compile(r"^[a-f0-9]{16,64}$")

REQUIRED_TOP_KEYS = frozenset(
    {
        "schema_version",
        "sample_id",
        "source_dataset",
        "dataset_license_tier",
        "clinical_isolated",
        "subject_hash",
        "recording_id",
        "split",
        "camera_view",
        "fps",
        "bbox",
        "canonical_skeleton_format",
        "keypoints_33",
        "biomechanical_features",
        "sensor_context",
        "targets",
    }
)

REQUIRED_FEATURE_KEYS = frozenset(
    {
        "window_seconds",
        "micro_sway_variance",
        "depth_non_planarity",
        "shoulder_roll_deg",
        "pelvic_obliquity_deg",
        "shoulder_hip_divergence_deg",
        "sagittal_trunk_lean_deg",
        "forward_head_angle_deg",
        "stance_ratio_lr",
        "stride_length_ratio",
        "mid_swing_clearance",
        "hip_drop_velocity",
        "peak_joint_jerk",
        "post_impact_immobility_s",
    }
)


def load_schema() -> dict[str, Any]:
    """Load the JSON schema defining canonical presence records."""
    return json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))


def _is_finite_number(value: Any) -> bool:
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(float(value))
    )


def _check_no_demographic_keys(obj: Any) -> None:
    if isinstance(obj, dict):
        for key, value in obj.items():
            if str(key).lower() in FORBIDDEN_DEMOGRAPHIC_KEYS:
                raise ValueError(f"Forbidden demographic field: {key}")
            _check_no_demographic_keys(value)
    elif isinstance(obj, list):
        for item in obj:
            _check_no_demographic_keys(item)


def validate_annotation(record: dict[str, Any]) -> None:
    """Validate canonical schema compliance and orthogonal risk/bias invariants."""
    if not isinstance(record, dict):
        raise ValueError("Annotation record must be a mapping")
    _check_no_demographic_keys(record)

    missing = REQUIRED_TOP_KEYS - record.keys()
    extra = record.keys() - REQUIRED_TOP_KEYS
    if missing or extra:
        raise ValueError(f"Unexpected top-level keys (missing={missing}, extra={extra})")

    if record["schema_version"] != "1.0.0":
        raise ValueError("schema_version must equal 1.0.0")
    if record["clinical_isolated"] is not True:
        raise ValueError("clinical_isolated must be True per AGENTS.md")
    if record["dataset_license_tier"] not in LICENSE_TIERS:
        raise ValueError(f"Invalid dataset_license_tier: {record['dataset_license_tier']}")
    if not SUBJECT_HASH_RE.match(str(record["subject_hash"])):
        raise ValueError("subject_hash must be a lowercase hex SHA prefix (16-64 chars)")
    if record["split"] not in SPLITS:
        raise ValueError(f"Invalid split: {record['split']}")
    if record["camera_view"] not in CAMERA_VIEWS:
        raise ValueError(f"Invalid camera_view: {record['camera_view']}")
    if not _is_finite_number(record["fps"]) or not (0 < float(record["fps"]) <= 240):
        raise ValueError("fps must be in (0, 240]")

    bbox = record["bbox"]
    if (
        not isinstance(bbox, list)
        or len(bbox) != 4
        or not all(_is_finite_number(v) and 0 <= float(v) <= 1 for v in bbox)
    ):
        raise ValueError("bbox must be 4 normalized finite floats in [0, 1]")

    if record["canonical_skeleton_format"] != "mediapipe_33":
        raise ValueError("canonical_skeleton_format must be mediapipe_33")
    keypoints = record["keypoints_33"]
    if not isinstance(keypoints, list) or len(keypoints) != 33:
        raise ValueError("keypoints_33 must have length 33")
    for idx, pt in enumerate(keypoints):
        if (
            not isinstance(pt, list)
            or len(pt) != 4
            or not all(_is_finite_number(v) for v in pt)
            or not (0.0 <= float(pt[3]) <= 1.0)
        ):
            raise ValueError(f"Invalid landmark {idx} in keypoints_33")

    feats = record["biomechanical_features"]
    if not isinstance(feats, dict) or feats.keys() != REQUIRED_FEATURE_KEYS:
        raise ValueError("biomechanical_features keys do not match schema")
    for k, val in feats.items():
        if k in {"stance_ratio_lr", "stride_length_ratio", "mid_swing_clearance"}:
            if val is not None and (not _is_finite_number(val) or float(val) < 0):
                raise ValueError(f"Feature {k} must be non-negative or None")
        elif not _is_finite_number(val):
            raise ValueError(f"Feature {k} must be finite")

    ctx = record["sensor_context"]
    if ctx.keys() != {
        "carrying_load",
        "assistive_aid",
        "partial_lower_body_occluded",
        "lighting_lux_band",
    }:
        raise ValueError("Invalid sensor_context keys")
    if ctx["lighting_lux_band"] not in {"low", "normal", "bright"}:
        raise ValueError("Invalid lighting_lux_band")

    targets = record["targets"]
    if targets.keys() != {
        "liveness",
        "posture_profile",
        "gait_profile",
        "action_state",
        "risk_tier",
    }:
        raise ValueError("Invalid targets keys")

    live = targets["liveness"]
    if live.keys() != {"is_live", "liveness_score", "artifact_type"}:
        raise ValueError("Invalid targets.liveness keys")
    if not isinstance(live["is_live"], bool):
        raise ValueError("targets.liveness.is_live must be bool")
    if not _is_finite_number(live["liveness_score"]) or not (
        0.0 <= float(live["liveness_score"]) <= 1.0
    ):
        raise ValueError("targets.liveness.liveness_score must be in [0, 1]")
    if live["artifact_type"] is not None and live["artifact_type"] not in ARTIFACT_TYPES:
        raise ValueError(f"Invalid artifact_type: {live['artifact_type']}")

    posture = targets["posture_profile"]
    gait = targets["gait_profile"]
    action = targets["action_state"]
    risk = targets["risk_tier"]
    if posture not in POSTURE_PROFILES:
        raise ValueError(f"Invalid posture_profile: {posture}")
    if gait not in GAIT_PROFILES:
        raise ValueError(f"Invalid gait_profile: {gait}")
    if action not in ACTION_STATES:
        raise ValueError(f"Invalid action_state: {action}")
    if risk not in RISK_TIERS:
        raise ValueError(f"Invalid risk_tier: {risk}")

    # Enforce orthogonal bias & safety separation invariants
    if not live["is_live"]:
        if risk != "NONE":
            raise ValueError("Non-live spoof/artifact must suppress risk_tier to NONE")
        if live["artifact_type"] is None:
            raise ValueError("Non-live target requires an explicit artifact_type")
    elif live["artifact_type"] is not None:
        raise ValueError("Live target cannot specify spoof artifact_type")

    if action not in ACUTE_FALL_STATES | ERRATIC_ACTION_STATES:
        if risk not in NON_ACUTE_RISK_TIERS:
            raise ValueError(
                f"Postural/gait differences without acute action cannot escalate to {risk}"
            )
    if action in ACUTE_FALL_STATES and live["is_live"] and risk != "CRITICAL_ALERT":
        raise ValueError(f"Acute fall/inactivity action {action} requires CRITICAL_ALERT")
    if action in ERRATIC_ACTION_STATES and live["is_live"] and risk not in {"HIGH_VERIFY", "CRITICAL_ALERT"}:
        raise ValueError(f"Erratic/aggressive action {action} requires HIGH_VERIFY or CRITICAL_ALERT")


def load_sample_annotations(path: Path | None = None) -> list[dict[str, Any]]:
    """Read and validate JSONL annotations from disk."""
    target = path or SAMPLES_PATH
    rows = []
    for line in target.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        item = json.loads(line)
        validate_annotation(item)
        rows.append(item)
    return rows
