"""Run XGBoost outside the PyTorch process on macOS (separate OpenMP runtimes)."""

import sys
from pathlib import Path

import numpy as np
from xgboost import XGBClassifier


def run(folder, depth):
    path = folder / "boost.ubj"
    model = XGBClassifier(
        n_estimators=60, max_depth=depth, learning_rate=0.1, random_state=17, n_jobs=1
    )
    with np.load(folder / "request.npz") as data:
        if "y" in data:
            model.fit(data["x"], data["y"], sample_weight=data["weight"])
            model.save_model(path)
        else:
            model.load_model(path)
        np.save(folder / "prediction.npy", model.predict_proba(data["v"])[:, 1])


if __name__ == "__main__":
    run(Path(sys.argv[1]), int(sys.argv[2]))
