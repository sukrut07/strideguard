"""Isolated experimental camera presence, posture, gait, and safety research."""

from .biomechanics import (
    THRESHOLDS,
    MultiPersonProximity,
    classify_axes,
    compute_multi_person_proximity,
    extract_window_features,
)
from .evaluate import (
    apply_temperature_scaling,
    benchmark_latency,
    brier_score,
    compute_average_precision,
    compute_binary_roc_auroc,
    compute_ece,
    evaluate_axis_metrics,
    evaluate_predictions,
    fit_temperature_scaler,
    generate_loso_folds,
    select_constrained_threshold,
    subgroup_false_positive_matrix,
    verify_subject_disjoint_splits,
)
from .keypoints import (
    DATASET_CATALOG,
    FORMAT_MAPPINGS,
    MEDIAPIPE_33_LANDMARKS,
    HarmonizedSequence,
    harmonize_sequence,
    mapping_matrix_markdown,
    resample_canonical_sequence,
)
from .schema import (
    load_sample_annotations,
    load_schema,
    validate_annotation,
)

__all__ = [
    "DATASET_CATALOG",
    "FORMAT_MAPPINGS",
    "HarmonizedSequence",
    "MEDIAPIPE_33_LANDMARKS",
    "MultiPersonProximity",
    "THRESHOLDS",
    "apply_temperature_scaling",
    "benchmark_latency",
    "brier_score",
    "classify_axes",
    "compute_average_precision",
    "compute_binary_roc_auroc",
    "compute_ece",
    "compute_multi_person_proximity",
    "evaluate_axis_metrics",
    "evaluate_predictions",
    "extract_window_features",
    "fit_temperature_scaler",
    "generate_loso_folds",
    "harmonize_sequence",
    "load_sample_annotations",
    "load_schema",
    "mapping_matrix_markdown",
    "resample_canonical_sequence",
    "select_constrained_threshold",
    "subgroup_false_positive_matrix",
    "validate_annotation",
    "verify_subject_disjoint_splits",
]
