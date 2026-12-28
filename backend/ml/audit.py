"""Offline analysis of measurement error on paired, independently timed visits."""

import csv
import json
import sys

import numpy as np
import shap
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import GroupKFold
from xgboost import XGBRegressor

FEATURES = ("coverage", "median_visibility", "fps", "path_fraction", "mean_luminance")


def audit(rows):
    groups = np.array([r["participant"] for r in rows])
    if len(set(groups)) < 5 or "" in groups:
        raise ValueError("Need five or more participant groups")
    x = np.array([[float(r[k]) for k in FEATURES] for r in rows])
    y = np.array([abs(float(r["estimate_s"]) - float(r["stopwatch_s"])) for r in rows])
    if not np.isfinite(x).all() or not np.isfinite(y).all():
        raise ValueError("Missing or invalid measurements")
    pred = np.zeros_like(y)
    effects = np.zeros_like(x)
    for train, test in GroupKFold(5).split(x, y, groups):
        model = XGBRegressor(
            max_depth=2, n_estimators=40, n_jobs=1, random_state=42
        ).fit(x[train], y[train])
        pred[test] = model.predict(x[test])
        effects[test] = shap.TreeExplainer(model).shap_values(x[test])
    return {
        "visits": len(y),
        "mean_absolute_timing_difference_s": float(y.mean()),
        "error_model_mae_s": float(mean_absolute_error(y, pred)),
        "mean_absolute_shap_s": dict(
            zip(FEATURES, np.abs(effects).mean(0), strict=True)
        ),
    }


if __name__ == "__main__":
    with open(sys.argv[1], newline="") as f:
        print(json.dumps(audit(list(csv.DictReader(f))), indent=2))
