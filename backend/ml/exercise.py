"""Research-only causal angle classifier. Run with python -m backend.ml.exercise."""

import copy
import csv
import io
import json
from zipfile import ZipFile

import numpy as np
from sklearn import metrics as m
from sklearn.ensemble import (
    ExtraTreesClassifier,
    HistGradientBoostingClassifier,
    RandomForestClassifier,
)
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.neural_network import MLPClassifier

from .baseline import ROOT, checked

DOC = ROOT / "docs"
WINDOW = 96


def save(name, obj):
    (DOC / name).write_text(json.dumps(obj, indent=2, allow_nan=False) + "\n")


def load():
    path = checked(
        "kaggle.zip", "099c8ce1d587e61e3be77a5e0e2c26c2b923ca6d88cb4acb7197454dba2a16fe"
    )
    with ZipFile(path) as z:
        rows = list(csv.DictReader(io.StringIO(z.read("exercise_angles.csv").decode())))
    assert all(r["Side"] == "left" for r in rows)
    labels = np.array([r["Label"] for r in rows])
    x = np.array(
        [
            [
                float(r[j + "_Angle"])
                for j in ("Shoulder", "Elbow", "Hip", "Knee", "Ankle")
            ]
            for r in rows
        ]
    )
    assert np.isfinite(x).all() and x.min() >= 0 and x.max() <= 180
    return x, labels


def split(labels):
    parts = [[], [], []]
    for label in np.unique(labels):
        ids = np.flatnonzero(labels == label)
        assert np.all(np.diff(ids) == 1)
        for block in np.array_split(ids[: int(0.75 * len(ids))], 2):
            cut = int(0.8 * len(block))
            parts[0].append(block[: cut - WINDOW])
            parts[1].append(block[cut:-WINDOW])
        parts[2].append(ids[int(0.8 * len(ids)) :])
    return parts


def features(x):
    # Left-pad with first observation. No future frames or activity IDs.
    w = np.lib.stride_tricks.sliding_window_view(
        np.pad(x, ((WINDOW - 1, 0), (0, 0)), mode="edge"), WINDOW, axis=0
    )
    d = np.diff(w, axis=2)
    centered = w - w.mean(2, keepdims=True)
    hip, knee = centered[:, 2], centered[:, 3]
    return np.column_stack(
        [
            x,
            w.mean(2),
            np.ptp(w, axis=2),
            abs(d).mean(2),
            abs(x[:, 2] - x[:, 3]),
            np.ptp(w[:, 2] - w[:, 3], axis=1),
            abs(d[:, 2] - d[:, 3]).mean(1),
            (hip * knee).mean(1)
            / np.sqrt((1 + (hip**2).mean(1)) * (1 + (knee**2).mean(1))),
        ]
    )


def score(y, p, t):
    tn, fp, fn, tp = map(int, m.confusion_matrix(y, p >= t, labels=[0, 1]).ravel())
    return dict(
        confusion=[[tn, fp], [fn, tp]],
        precision=tp / max(tp + fp, 1),
        recall=tp / (tp + fn),
        specificity=tn / (tn + fp),
        accuracy=(tp + tn) / len(y),
        balanced_accuracy=m.balanced_accuracy_score(y, p >= t),
        f1=m.f1_score(y, p >= t),
        mcc=m.matthews_corrcoef(y, p >= t),
        roc_auc=m.roc_auc_score(y, p),
        average_precision=m.average_precision_score(y, p),
        brier=m.brier_score_loss(y, p),
        coverage=1.0,
    )


def train():
    x, activity = load()
    parts = split(activity)
    sets = [set(map(tuple, x[np.concatenate(b)])) for b in parts]
    assert all(sets[i].isdisjoint(sets[j]) for i, j in [(0, 1), (1, 2), (0, 2)])
    y = (activity == "Squats").astype(int)
    ids = [np.concatenate(b) for b in parts]
    ids[2].sort()  # Preserve file order even across the gaps between held-out runs.
    a, b, c = [y[i] for i in ids]

    def design(blocks):
        return np.vstack([features(x[i]) for i in blocks])

    u, v = map(design, parts[:2])
    mean = u.mean(0)
    scale = u.std(0)
    u, v = [(z - mean) / scale for z in (u, v)]
    rng = np.random.default_rng(17)
    missing = [4, 9, 14, 19]

    def mask(z):
        z = z.copy()
        z[:, missing] = 0
        return z

    comparisons = {}
    best = None

    def compare(name, model, width):
        nonlocal best
        p = model.predict_proba(v[:, :width])[:, 1]
        pr, re, ts = m.precision_recall_curve(b, p)
        f = 2 * pr * re / (pr + re + 1e-12)
        t = float(ts[f.argmax()])
        comparisons[name] = dict(threshold=t, **score(b, p, t))
        print(name, round(f.max(), 4), round(t, 4), flush=True)
        if name.startswith("mlp") and (best is None or f.max() > best[0]):
            best = (f.max(), name, model, width, t)

    for name, model, width in [
        (
            "frame",
            ExtraTreesClassifier(n_estimators=40, max_depth=10, random_state=17),
            5,
        ),
        ("logistic", LogisticRegression(), 24),
        (
            "forest",
            RandomForestClassifier(n_estimators=40, max_depth=10, random_state=17),
            24,
        ),
        (
            "extra",
            ExtraTreesClassifier(n_estimators=48, max_depth=12, random_state=17),
            24,
        ),
        (
            "hist",
            HistGradientBoostingClassifier(random_state=17, early_stopping=False),
            24,
        ),
    ]:
        model.fit(np.vstack([u, mask(u)])[:, :width], np.tile(a, 2))
        compare(name, model, width)
    curves = {}
    for weight in [1, 3]:
        net = MLPClassifier(
            hidden_layer_sizes=(48, 24),
            batch_size=128,
            random_state=17,
            learning_rate_init=0.002,
            alpha=0.01,
        )
        losses = []
        checkpoint = None
        for epoch in range(60):
            z = u + rng.normal(0, 0.035, u.shape)
            drop = rng.random(len(z)) < 0.2
            z[drop] = mask(z[drop])
            net.partial_fit(
                z, a, classes=[0, 1], sample_weight=np.where(a, weight, 1.0)
            )
            val = m.log_loss(b, net.predict_proba(v))
            losses.append([net.loss_, val])
            if checkpoint is None or val < checkpoint[0]:
                checkpoint = (val, epoch, copy.deepcopy(net))
            elif epoch - checkpoint[1] >= 10:
                break
        name = f"mlp{weight}"
        curves[name] = dict(best_epoch=checkpoint[1] + 1, loss=losses)
        compare(name, checkpoint[2], 24)
    _, name, model, width, t = best
    print("selected", name)
    if not isinstance(model, MLPClassifier):
        raise RuntimeError("Review new winner before changing the browser format")
    artifact = dict(
        version=2,
        window=WINDOW,
        mean=mean.tolist(),
        scale=scale.tolist(),
        weights=[i.tolist() for i in model.coefs_],
        bias=[i.tolist() for i in model.intercepts_],
        threshold=t,
    )
    out = ROOT / "web/src/components/pose/exercise.json"

    # Continuous playback, no reset at test class boundaries.
    w = (features(x[ids[2]]) - mean) / scale
    p = model.predict_proba(w)[:, 1]
    with checked(
        "hf.csv", "1206b22bcc248ee462288cdcb3cf3253231ec5f9e021e30c9a97b6d0edec9170"
    ).open() as f:
        rows = list(csv.DictReader(f))
    cos = np.array(
        [
            [
                float(r["left_" + j + "_cos"])
                for j in ("arm", "elbow", "waist_leg", "knee")
            ]
            for r in rows
        ]
    )
    assert np.isfinite(cos).all() and abs(cos).max() <= 1.00001
    ext = np.column_stack([np.degrees(np.arccos(cos.clip(-1, 1))), np.zeros(len(rows))])
    hits = model.predict_proba(mask((features(ext) - mean) / scale))[:, 1] >= t
    labels = np.array([r["label"] for r in rows])

    def counts(z):
        return {str(k): int(sum(z == k)) for k in np.unique(z)}

    report = dict(
        train=score(a, model.predict_proba(u)[:, 1], t),
        validation=comparisons,
        test=score(c, p, t),
        external=dict(
            rows=len(rows),
            matches=int(sum(hits)),
            rate=float(hits.mean()),
            activities=counts(labels),
            false_matches=counts(labels[hits]),
        ),
        test_matches=counts(activity[ids[2]][p >= t]),
    )
    print(report["test"], report["external"], report["test_matches"])
    report["importance_validation_f1"] = permutation_importance(
        model, v, b, scoring="f1", random_state=17, n_repeats=3
    ).importances_mean.tolist()
    report["correlation_train"] = np.corrcoef(u.T).round(3).tolist()
    report["validation_sweep"] = {
        str(i): score(b, model.predict_proba(v)[:, 1], i / 100)
        for i in range(5, 100, 5)
    }
    from sklearn.calibration import calibration_curve

    report["calibration_test"] = np.array(calibration_curve(c, p, n_bins=10)).tolist()
    for key, curve in [
        ("roc", m.roc_curve),
        ("precision_recall", m.precision_recall_curve),
    ]:
        first, second, _ = curve(c, p)
        indices = np.linspace(0, len(first) - 1, 101, dtype=int)
        report[key] = (
            np.column_stack([first[indices], second[indices]]).round(6).tolist()
        )
    report["test"]["false_positive_rate"] = 1 - report["test"]["specificity"]
    report["test"]["false_negative_rate"] = 1 - report["test"]["recall"]
    # Check sensitivity to the arbitrary ordering of the five test blocks.
    original = np.concatenate(parts[2])
    source_p = model.predict_proba((features(x[original]) - mean) / scale)[:, 1]
    report["alphabetical_test"] = score(y[original], source_p, t)
    report["reset_per_block_test"] = score(
        y[original], model.predict_proba((design(parts[2]) - mean) / scale)[:, 1], t
    )
    old = json.loads((DOC / "baseline-model.json").read_text())
    z = x[ids[2]] / 180
    for matrix, bias in zip(old["weights"], old["bias"], strict=True):
        z = z @ np.array(matrix) + bias
        if z.shape[1] > 1:
            z = np.maximum(0, z)
    old_p = 1 / (1 + np.exp(-z[:, 0]))
    report["baseline"] = score(c, old_p, old["threshold"])
    assert (
        report["baseline"]["confusion"]
        == json.loads((DOC / "baseline.json").read_text())["confusion"]
    )
    report["baseline_matches"] = counts(activity[ids[2]][old_p >= old["threshold"]])
    save("evaluation.json", report)
    save(
        "manifest.json",
        dict(
            sources=[
                dict(
                    file="kaggle.zip",
                    dataset="mrigaankjaswal/exercise-detection-dataset",
                    license="CC0 per listing",
                    transform="left joint degrees",
                    splits=["train", "validation", "test"],
                ),
                dict(
                    file="hf.csv",
                    dataset="shanover/exercise-mediapipe-4exercise",
                    license="unspecified, external research only",
                    transform="left cosines to degrees, standardized ankle features zeroed",
                ),
            ],
            kaggle=[counts(activity[i]) for i in ids],
            duplicates=len(x) - len(set(map(tuple, x))),
            purged=len(x) - sum(map(len, ids)),
            external=counts(labels),
            subjects=None,
            recordings=None,
            window=WINDOW,
        ),
    )
    probes = np.vstack([np.zeros(5), np.full(5, 180), rng.uniform(0, 180, (96, 5))])
    save(
        "training.json",
        dict(
            version=2,
            selected=name,
            threshold=t,
            curves=curves,
            training=len(a),
            validation=len(b),
            test=len(c),
            probes=probes.tolist(),
            expected=model.predict_proba((features(probes) - mean) / scale)[
                :, 1
            ].tolist(),
        ),
    )
    out.write_text(json.dumps(artifact) + "\n")
    np.savetxt(
        ROOT / "data/training/test-angles.csv",
        np.column_stack([x[ids[2]], p]),
        delimiter=",",
    )


if __name__ == "__main__":
    train()
