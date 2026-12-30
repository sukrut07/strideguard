"""Anti-bias, hard-negative, and subject-disjoint evaluation harness."""

from __future__ import annotations

import time
from collections.abc import Callable, Iterable
from typing import Any

import numpy as np

ACUTE_RISK_TIERS = frozenset({"HIGH_VERIFY", "CRITICAL_ALERT"})


def verify_subject_disjoint_splits(records: Iterable[dict[str, Any]]) -> dict[str, int]:
    """Ensure zero participant or recording overlap across train/validation/test splits."""
    subject_splits: dict[str, set[str]] = {}
    recording_splits: dict[str, set[str]] = {}
    counts: dict[str, int] = {"train": 0, "validation": 0, "test": 0, "external": 0}

    for rec in records:
        split = str(rec["split"])
        subj = str(rec["subject_hash"])
        rec_id = str(rec["recording_id"])
        counts[split] = counts.get(split, 0) + 1
        if split != "external":
            subject_splits.setdefault(subj, set()).add(split)
            recording_splits.setdefault(rec_id, set()).add(split)

    leaked_subjects = [s for s, sp in subject_splits.items() if len(sp) > 1]
    leaked_recordings = [r for r, sp in recording_splits.items() if len(sp) > 1]
    if leaked_subjects or leaked_recordings:
        raise ValueError(
            f"Participant/recording split leakage detected: subjects={leaked_subjects[:5]}, "
            f"recordings={leaked_recordings[:5]}"
        )
    return counts


def generate_loso_folds(
    records: list[dict[str, Any]],
) -> list[tuple[str, list[dict[str, Any]], list[dict[str, Any]]]]:
    """Build Leave-One-Subject-Out (LOSO) folds excluding external evaluation records."""
    core = [r for r in records if r["split"] != "external"]
    subjects = sorted({str(r["subject_hash"]) for r in core})
    folds = []
    for held_out in subjects:
        train = [r for r in core if str(r["subject_hash"]) != held_out]
        val = [r for r in core if str(r["subject_hash"]) == held_out]
        folds.append((held_out, train, val))
    return folds


def compute_binary_roc_auroc(y_true: np.ndarray, y_score: np.ndarray) -> float | None:
    """Exact rank/trapezoidal AUROC with pure NumPy; returns None for single-class inputs."""
    yt = np.asarray(y_true, dtype=bool)
    ys = np.asarray(y_score, dtype=np.float64)
    if yt.shape != ys.shape or yt.size == 0:
        raise ValueError("y_true and y_score must have matching non-empty shape")
    pos = int(np.sum(yt))
    neg = int(yt.size - pos)
    if pos == 0 or neg == 0:
        return None
    order = np.argsort(-ys, kind="mergesort")
    yt_sorted = yt[order]
    tps = np.cumsum(yt_sorted)
    fps = np.cumsum(~yt_sorted)
    tpr = np.concatenate(([0.0], tps / pos, [1.0]))
    fpr = np.concatenate(([0.0], fps / neg, [1.0]))
    return float(np.trapezoid(tpr, fpr))


def compute_average_precision(y_true: np.ndarray, y_score: np.ndarray) -> float | None:
    """Stepwise Precision-Recall AUPRC using pure NumPy."""
    yt = np.asarray(y_true, dtype=bool)
    ys = np.asarray(y_score, dtype=np.float64)
    pos = int(np.sum(yt))
    if pos == 0 or pos == yt.size:
        return None
    order = np.argsort(-ys, kind="mergesort")
    yt_sorted = yt[order]
    tps = np.cumsum(yt_sorted)
    ranks = np.arange(1, yt.size + 1)
    precision = tps / ranks
    return float(np.sum(precision[yt_sorted]) / pos)


def compute_ece(
    y_true: np.ndarray, y_prob: np.ndarray, n_bins: int = 10
) -> float:
    """Expected Calibration Error across confidence bins in [0, 1]."""
    yt = np.asarray(y_true, dtype=np.float64)
    yp = np.clip(np.asarray(y_prob, dtype=np.float64), 0.0, 1.0)
    if yt.size == 0:
        return 0.0
    edges = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    for i in range(n_bins):
        lo, hi = edges[i], edges[i + 1]
        in_bin = (yp >= lo) & (yp < hi if i < n_bins - 1 else yp <= hi)
        if np.any(in_bin):
            ece += (float(np.sum(in_bin)) / yt.size) * abs(
                float(np.mean(yt[in_bin])) - float(np.mean(yp[in_bin]))
            )
    return round(ece, 5)


def brier_score(y_true: np.ndarray, y_prob: np.ndarray) -> float:
    """Mean squared probability calibration error."""
    yt = np.asarray(y_true, dtype=np.float64)
    yp = np.clip(np.asarray(y_prob, dtype=np.float64), 0.0, 1.0)
    return round(float(np.mean((yp - yt) ** 2)), 5)


def apply_temperature_scaling(probs: np.ndarray, temperature: float) -> np.ndarray:
    """Apply post-hoc temperature scaling T to probabilities strictly bounded in (0, 1)."""
    if temperature <= 0:
        raise ValueError("temperature must be positive")
    p = np.clip(np.asarray(probs, dtype=np.float64), 1e-6, 1.0 - 1e-6)
    logits = np.log(p / (1.0 - p))
    scaled = logits / float(temperature)
    return 1.0 / (1.0 + np.exp(-np.clip(scaled, -40.0, 40.0)))


def fit_temperature_scaler(probs: np.ndarray, y_true: np.ndarray) -> float:
    """Fit post-hoc temperature scalar T on validation out-of-fold probabilities only."""
    p = np.clip(np.asarray(probs, dtype=np.float64), 1e-6, 1.0 - 1e-6)
    yt = np.asarray(y_true, dtype=np.float64)
    if p.shape != yt.shape or p.size == 0:
        raise ValueError("probs and y_true must match and be non-empty")
    logits = np.log(p / (1.0 - p))

    def nll(temp: float) -> float:
        scaled = 1.0 / (1.0 + np.exp(-np.clip(logits / temp, -40.0, 40.0)))
        scaled = np.clip(scaled, 1e-7, 1.0 - 1e-7)
        return float(-np.mean(yt * np.log(scaled) + (1.0 - yt) * np.log(1.0 - scaled)))

    grid = np.geomspace(0.2, 5.0, 81)
    best_t = float(grid[int(np.argmin([nll(float(t)) for t in grid]))])
    # Local golden-section refinement around best grid point
    lo, hi = max(0.1, best_t * 0.75), min(10.0, best_t * 1.25)
    phi = (5.0**0.5 - 1.0) / 2.0
    c = hi - phi * (hi - lo)
    d = lo + phi * (hi - lo)
    for _ in range(25):
        if nll(c) < nll(d):
            hi = d
            d = c
            c = hi - phi * (hi - lo)
        else:
            lo = c
            c = d
            d = lo + phi * (hi - lo)
    return round(0.5 * (lo + hi), 5)


def select_constrained_threshold(
    y_true: np.ndarray,
    probs: np.ndarray,
    *,
    min_specificity: float = 0.96,
    min_recall: float = 0.85,
) -> dict[str, Any]:
    """Select validation threshold maximizing F1 under specificity & recall bounds."""
    yt = np.asarray(y_true, dtype=bool)
    yp = np.asarray(probs, dtype=np.float64)
    if yt.shape != yp.shape or yt.size == 0:
        raise ValueError("y_true and probs must have matching non-empty shape")

    candidates = np.unique(np.clip(np.concatenate(([0.05], yp, [0.95])), 0.0, 1.0))
    best_feasible: dict[str, Any] | None = None
    best_fallback: dict[str, Any] | None = None

    for th in candidates:
        pred = yp >= float(th)
        tp = int(np.sum(pred & yt))
        fp = int(np.sum(pred & ~yt))
        fn = int(np.sum(~pred & yt))
        tn = int(np.sum(~pred & ~yt))
        prec = tp / (tp + fp) if (tp + fp) else 0.0
        rec = tp / (tp + fn) if (tp + fn) else 0.0
        spec = tn / (tn + fp) if (tn + fp) else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) else 0.0
        bal_acc = 0.5 * (rec + spec)
        row = {
            "threshold": round(float(th), 5),
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "specificity": round(spec, 4),
            "f1": round(f1, 4),
            "balanced_accuracy": round(bal_acc, 4),
        }
        if spec >= min_specificity and rec >= min_recall:
            if best_feasible is None or row["f1"] > best_feasible["f1"]:
                best_feasible = {**row, "constraint_met": True}
        if best_fallback is None or (row["balanced_accuracy"], row["f1"]) > (
            best_fallback["balanced_accuracy"],
            best_fallback["f1"],
        ):
            best_fallback = {**row, "constraint_met": False}

    assert best_fallback is not None
    return best_feasible or best_fallback


def evaluate_axis_metrics(
    y_true: list[str], y_pred: list[str], labels: list[str]
) -> dict[str, Any]:
    """Compute per-class Precision, Recall, Specificity, F1, Balanced Acc, and Confusion Matrix."""
    if len(y_true) != len(y_pred) or not y_true:
        raise ValueError("y_true and y_pred must be non-empty equal-length sequences")
    idx_map = {lbl: i for i, lbl in enumerate(labels)}
    n = len(labels)
    cm = np.zeros((n, n), dtype=int)
    for yt, yp in zip(y_true, y_pred, strict=True):
        if yt in idx_map and yp in idx_map:
            cm[idx_map[yt], idx_map[yp]] += 1

    per_class: dict[str, dict[str, float | int]] = {}
    recalls: list[float] = []
    f1s: list[float] = []
    total = int(cm.sum())
    for i, lbl in enumerate(labels):
        tp = int(cm[i, i])
        fp = int(cm[:, i].sum() - tp)
        fn = int(cm[i, :].sum() - tp)
        tn = int(total - tp - fp - fn)
        prec = tp / (tp + fp) if (tp + fp) else 0.0
        rec = tp / (tp + fn) if (tp + fn) else 0.0
        spec = tn / (tn + fp) if (tn + fp) else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) else 0.0
        support = int(cm[i, :].sum())
        if support > 0:
            recalls.append(rec)
            f1s.append(f1)
        per_class[lbl] = {
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "specificity": round(spec, 4),
            "f1": round(f1, 4),
            "support": support,
        }

    return {
        "labels": labels,
        "macro_f1": round(float(np.mean(f1s)) if f1s else 0.0, 4),
        "balanced_accuracy": round(float(np.mean(recalls)) if recalls else 0.0, 4),
        "confusion_matrix": cm.tolist(),
        "per_class": per_class,
    }


def subgroup_false_positive_matrix(
    records: list[dict[str, Any]], predictions: list[dict[str, Any]]
) -> dict[str, dict[str, Any]]:
    """Measure false threat/fall/scoliosis alerts across fairness-critical subgroups."""
    if len(records) != len(predictions):
        raise ValueError("records and predictions must align 1-to-1")

    subgroups: dict[str, list[tuple[dict[str, Any], dict[str, Any]]]] = {
        "baseline_live": [],
        "postural_asymmetry_or_stoop": [],
        "gait_impairment_or_freezing": [],
        "carrying_load": [],
        "partial_lower_occlusion": [],
        "non_live_spoof": [],
        "acute_fall_or_erratic": [],
    }

    for rec, pred in zip(records, predictions, strict=True):
        tgt = rec["targets"]
        ctx = rec["sensor_context"]
        if not tgt["liveness"]["is_live"]:
            subgroups["non_live_spoof"].append((rec, pred))
        elif tgt["action_state"] in {
            "fall_descent",
            "fall_impact_ground",
            "prolonged_inactivity",
            "erratic_high_jerk",
            "aggressive_interaction",
        }:
            subgroups["acute_fall_or_erratic"].append((rec, pred))
        else:
            if ctx["carrying_load"]:
                subgroups["carrying_load"].append((rec, pred))
            if ctx["partial_lower_body_occluded"]:
                subgroups["partial_lower_occlusion"].append((rec, pred))
            if tgt["posture_profile"] in {
                "forward_stooped",
                "lateral_tilt",
                "shoulder_asymmetric",
            }:
                subgroups["postural_asymmetry_or_stoop"].append((rec, pred))
            if tgt["gait_profile"] in {
                "limping_asymmetric",
                "shuffling_short_stride",
                "freezing_pause",
            }:
                subgroups["gait_impairment_or_freezing"].append((rec, pred))
            if (
                tgt["posture_profile"] == "neutral_upright"
                and tgt["gait_profile"] in {"symmetrical", "stationary"}
                and not ctx["carrying_load"]
            ):
                subgroups["baseline_live"].append((rec, pred))

    matrix: dict[str, dict[str, Any]] = {}
    for name, pairs in subgroups.items():
        n = len(pairs)
        if n == 0:
            matrix[name] = {"count": 0}
            continue
        false_high_crit = sum(
            1
            for rec, pred in pairs
            if rec["targets"]["risk_tier"] not in ACUTE_RISK_TIERS
            and pred["risk_tier"] in ACUTE_RISK_TIERS
        )
        false_live_spoof = sum(
            1
            for rec, pred in pairs
            if not rec["targets"]["liveness"]["is_live"]
            and pred["liveness"]["is_live"]
        )
        false_scoliosis = sum(
            1
            for rec, pred in pairs
            if rec["targets"]["posture_profile"] == "neutral_upright"
            and pred["posture_profile"] == "shoulder_asymmetric"
        )
        matrix[name] = {
            "count": n,
            "false_acute_threat_rate": round(false_high_crit / n, 4),
            "false_live_spoof_rate": round(false_live_spoof / n, 4)
            if name == "non_live_spoof"
            else 0.0,
            "false_shoulder_asym_rate": round(false_scoliosis / n, 4),
        }
    return matrix


def evaluate_predictions(
    records: list[dict[str, Any]],
    predictions: list[dict[str, Any]],
    *,
    enforce_disjoint: bool = True,
) -> dict[str, Any]:
    """Run full orthogonal multi-axis, AUROC, ECE, and anti-bias subgroup evaluation."""
    split_counts = verify_subject_disjoint_splits(records) if enforce_disjoint else {}

    true_posture = [r["targets"]["posture_profile"] for r in records]
    pred_posture = [p["posture_profile"] for p in predictions]
    true_gait = [r["targets"]["gait_profile"] for r in records]
    pred_gait = [p["gait_profile"] for p in predictions]
    true_action = [r["targets"]["action_state"] for r in records]
    pred_action = [p["action_state"] for p in predictions]
    true_risk = [r["targets"]["risk_tier"] for r in records]
    pred_risk = [p["risk_tier"] for p in predictions]

    true_live = np.array([r["targets"]["liveness"]["is_live"] for r in records])
    score_live = np.array([p["liveness"]["liveness_score"] for p in predictions])
    true_acute = np.array([r in ACUTE_RISK_TIERS for r in true_risk])
    score_acute = np.array(
        [1.0 if p in ACUTE_RISK_TIERS else 0.0 for p in pred_risk]
    )

    view_acc: dict[str, float] = {}
    for view in sorted({str(r["camera_view"]) for r in records}):
        idx = [i for i, r in enumerate(records) if r["camera_view"] == view]
        view_acc[view] = round(
            sum(1 for i in idx if pred_action[i] == true_action[i]) / len(idx), 4
        )

    return {
        "split_counts": split_counts,
        "liveness": {
            "auroc": compute_binary_roc_auroc(true_live, score_live),
            "auprc": compute_average_precision(true_live, score_live),
            "ece": compute_ece(true_live, score_live),
        },
        "acute_risk": {
            "auroc": compute_binary_roc_auroc(true_acute, score_acute),
            "auprc": compute_average_precision(true_acute, score_acute),
        },
        "posture_axis": evaluate_axis_metrics(
            true_posture,
            pred_posture,
            [
                "neutral_upright",
                "forward_stooped",
                "lateral_tilt",
                "shoulder_asymmetric",
                "crouched_bending",
            ],
        ),
        "gait_axis": evaluate_axis_metrics(
            true_gait,
            pred_gait,
            [
                "symmetrical",
                "limping_asymmetric",
                "shuffling_short_stride",
                "freezing_pause",
                "stationary",
            ],
        ),
        "action_axis": evaluate_axis_metrics(
            true_action,
            pred_action,
            [
                "standing_idle",
                "normal_walk",
                "normal_work_adl",
                "fall_descent",
                "fall_impact_ground",
                "prolonged_inactivity",
                "erratic_high_jerk",
                "aggressive_interaction",
            ],
        ),
        "risk_axis": evaluate_axis_metrics(
            true_risk,
            pred_risk,
            [
                "NONE",
                "INFO_ERGONOMIC",
                "ASSISTIVE_CHECK",
                "HIGH_VERIFY",
                "CRITICAL_ALERT",
            ],
        ),
        "anti_bias_subgroups": subgroup_false_positive_matrix(records, predictions),
        "camera_view_action_accuracy": view_acc,
    }


def benchmark_latency(
    fn: Callable[[], Any], iterations: int = 20
) -> dict[str, float]:
    """Measure CPU per-window runtime latency in milliseconds."""
    if iterations < 1:
        raise ValueError("iterations must be >= 1")
    samples_ms = []
    for _ in range(iterations):
        start = time.perf_counter()
        fn()
        samples_ms.append((time.perf_counter() - start) * 1000.0)
    arr = np.array(samples_ms, dtype=np.float64)
    mean_ms = float(np.mean(arr))
    return {
        "iterations": iterations,
        "mean_ms": round(mean_ms, 3),
        "p95_ms": round(float(np.percentile(arr, 95)), 3),
        "windows_per_sec": round(1000.0 / max(mean_ms, 1e-4), 1),
    }
