import numpy as np
import pytest

from backend.biomechanics.tug import analyse

setup = {"cue": 1, "line": 0.8, "chair": 0.2}


def trace():
    return [
        {
            "t": float(t),
            "x": float(np.interp(t, [0, 3, 7, 8, 12], [0.2, 0.2, 0.8, 0.8, 0.2])),
            "knee": 100 if t < 2 or t >= 13 else 170,
            "tilt": 4,
            "feet": np.sin(t * 10) * 0.08,
        }
        for t in np.arange(0, 14, 0.05)
    ]


def test_trace():
    frames = trace()
    result = analyse(frames, setup)
    assert result["metrics"]["TUG (s)"] == 12
    assert result["metrics"]["Mean walking speed (m/s)"] == 0.75
    for f in frames:
        f["x"] = 1 - f["x"]
    assert (
        analyse(frames, {"cue": 1, "line": 0.2, "chair": 0.8})["metrics"]
        == result["metrics"]
    )


@pytest.mark.parametrize("failure", ["gap", "incomplete", "no_walk", "no_cue"])
def test_rejection(failure):
    frames = trace()
    if failure == "gap":
        for f in frames[50:70]:
            del f["x"]
    if failure == "incomplete":
        frames = frames[:130]
    if failure == "no_walk":
        for f in frames:
            f["x"] = 0.2
    assert "reason" in analyse(frames, dict(setup, cue=0 if failure == "no_cue" else 1))


def test_insufficient_steps_suppress_gait_metrics():
    frames = trace()
    for f in frames:
        f["feet"] = 0
    result = analyse(frames, setup)
    assert "Cadence (steps/min)" not in result["metrics"]
    assert "Step asymmetry (%)" not in result["metrics"]


def test_short_occlusion():
    frames = trace()
    del frames[105]["x"]
    assert analyse(frames, setup)["metrics"]["TUG (s)"] == 12


def test_out_of_order_return():
    frames = trace()
    for f in frames:
        if 8.2 < f["t"] < 9.8:
            f["x"] = 0.2
    assert "reason" in analyse(frames, setup)


def test_invalid_calibration_and_timestamps():
    frames = trace()
    assert "reason" in analyse(frames, {"cue": 1, "line": 0.5, "chair": 0.5})
    assert "reason" in analyse(frames, {"cue": -1, "line": 0.8, "chair": 0.2})
    shuffled = frames.copy()
    shuffled[5], shuffled[4] = shuffled[4], shuffled[5]
    assert "reason" in analyse(shuffled, setup)
    later = [dict(f, t=f["t"] + 5.0) for f in frames]
    assert "reason" in analyse(later, {"cue": 1, "line": 0.8, "chair": 0.2})


def test_signal_filters_match_scipy():
    from scipy.ndimage import median_filter
    from scipy.signal import find_peaks

    from backend.biomechanics.tug import _median3, _peaks

    rng = np.random.default_rng(719)
    for size in (1, 2, 3, 20, 300):
        for _ in range(50):
            samples = rng.integers(-5, 6, size=size) * 0.0175
            np.testing.assert_array_equal(_median3(samples), median_filter(samples, 3))
            expected, _ = find_peaks(samples, prominence=0.035)
            np.testing.assert_array_equal(list(_peaks(samples, 0.035)), expected)
