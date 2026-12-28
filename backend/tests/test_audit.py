import pytest

pytest.importorskip("shap")
from backend.ml.audit import audit


def test_offline_only():
    rows = [
        {
            "participant": str(i // 2),
            "coverage": 0.98,
            "median_visibility": 0.9,
            "fps": 25,
            "path_fraction": 0.6,
            "mean_luminance": 100 + i,
            "estimate_s": 10 + i / 10,
            "stopwatch_s": 10,
        }
        for i in range(20)
    ]
    assert audit(rows)["mean_absolute_timing_difference_s"] == pytest.approx(0.95)
    with pytest.raises(ValueError):
        audit(rows[:4])
