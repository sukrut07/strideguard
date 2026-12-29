"""Optional local parity check against the real validation windows in the cache."""

import json
import subprocess

import numpy as np
import pytest

pytest.importorskip("torch")
pytest.importorskip("xgboost")
from backend.ml.acquire import LAB, ROOT
from backend.ml.lab import sequence


def test_optical_export(tmp_path):
    report = json.loads((ROOT / "docs/mocap/evaluation.json").read_text())
    probes = LAB / report["fingerprint"][:14] / "probes.json"
    if not probes.exists():
        pytest.skip("requires local research run")
    reference = json.loads(probes.read_text())
    for cache in LAB.glob("*.npz"):
        with np.load(cache) as data:
            if str(data["version"]) != cache.stem:
                continue
            rows = json.loads(str(data["records"]))
            win = data["windows"]
            val = win[[rows[i]["split"] == "validation" for i in win[:, 0]]]
            if len(val) != report["split"]["validation"]["windows"]:
                continue
            ids = np.linspace(0, len(val) - 1, len(reference["p"]), dtype=int)
            samples = sequence(data["features"], val[ids], 64, slice(None))
            file = tmp_path / "parity.json"
            file.write_text(
                json.dumps(
                    [
                        dict(frames=f.tolist(), expected=p)
                        for f, p in zip(samples, reference["p"], strict=True)
                    ]
                )
            )
            subprocess.run(
                ["node", "tests/optical.mjs", str(file)], cwd=ROOT / "web", check=True
            )
            return
    pytest.skip("missing cached features")
