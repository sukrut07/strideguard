"""Fit an exploratory squat-frame detector and export browser weights."""

import csv
import hashlib
import io
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from sklearn.metrics import confusion_matrix
from sklearn.neural_network import MLPClassifier

ROOT = Path(__file__).resolve().parents[2]


def checked(name, digest):
    path = ROOT / "data/training" / name
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Unexpected dataset version: {name}")
    return path


def train(destination=ROOT / "docs"):
    source = checked(
        "kaggle.zip", "099c8ce1d587e61e3be77a5e0e2c26c2b923ca6d88cb4acb7197454dba2a16fe"
    )
    external = checked(
        "hf.csv", "1206b22bcc248ee462288cdcb3cf3253231ec5f9e021e30c9a97b6d0edec9170"
    )
    with ZipFile(source) as archive:
        rows = list(
            csv.DictReader(io.StringIO(archive.read("exercise_angles.csv").decode()))
        )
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
    y = (labels == "Squats").astype(int)
    # Block by original row order per activity. Purge a gap and duplicates.
    train_mask = np.zeros(len(y), bool)
    test_mask = train_mask.copy()
    for label in np.unique(labels):
        ids = np.flatnonzero(labels == label)
        train_mask[ids[: int(0.75 * len(ids))]] = True
        test_mask[ids[int(0.8 * len(ids)) :]] = True
    known = set(map(tuple, x[train_mask]))
    test_mask &= np.array([tuple(row) not in known for row in x])
    model = MLPClassifier(
        hidden_layer_sizes=(32, 16),
        random_state=17,
        batch_size=128,
        learning_rate_init=0.003,
    )
    rng = np.random.default_rng(17)
    for epoch in range(35):
        batch = x[train_mask].copy()
        batch[rng.random(len(batch)) < 0.15, 4] = -180
        model.partial_fit(
            batch / 180,
            y[train_mask],
            classes=[0, 1],
            sample_weight=np.where(y[train_mask], 5.0, 1.0),
        )
        print(f"v1 epoch {epoch + 1:02d}/35  loss {model.loss_:.5f}", flush=True)
    threshold = 0.50

    def match(a):
        return model.predict_proba(a / 180)[:, 1] >= threshold

    with external.open() as f:
        negative = np.array(
            [
                [
                    float(r["left_" + j + "_cos"])
                    for j in ("arm", "elbow", "waist_leg", "knee")
                ]
                for r in csv.DictReader(f)
            ]
        )
    assert np.isfinite(negative).all() and np.abs(negative).max() <= 1.00001
    hits = match(
        np.column_stack(
            [np.degrees(np.arccos(negative.clip(-1, 1))), np.full(len(negative), -180)]
        )
    )
    results = dict(
        epochs=len(model.loss_curve_),
        training=int(train_mask.sum()),
        test=int(test_mask.sum()),
        confusion=confusion_matrix(y[test_mask], match(x[test_mask])).tolist(),
        external_rows=len(hits),
        external_matches=int(hits.sum()),
        loss=model.loss_curve_,
    )
    print({k: v for k, v in results.items() if k != "loss"})
    probes = np.array(
        [[40, 75, 120, 110, 160], [155, 165, 175, 170, 160], [0, 0, 0, 0, 0]]
    )
    results["probes"] = probes.tolist()
    results["expected"] = model.predict_proba(probes / 180)[:, 1].tolist()
    out = destination / "baseline-model.json"
    artifact = dict(
        weights=[w.tolist() for w in model.coefs_],
        bias=[b.tolist() for b in model.intercepts_],
        threshold=threshold,
    )
    out.write_text(json.dumps(artifact) + "\n")
    (destination / "baseline.json").write_text(json.dumps(results, indent=2) + "\n")


if __name__ == "__main__":
    train()
