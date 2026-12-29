import numpy as np
import pytest

pytest.importorskip("torch")
pytest.importorskip("xgboost")
from backend.ml.lab import candidates, sequence, threshold
from backend.ml.mocap import clean, encode, partition


def skeleton():
    side = np.array(
        [
            [0.2, 0, 1.5],
            [0.15, 0, 1],
            [0.15, 0.1, 0.55],
            [0.15, 0, 0.1],
            [0.15, 0.2, 0.05],
        ]
    )
    paired = np.stack([side * [-1, 1, 1], side], 1)
    return np.tile(paired.reshape(1, 10, 3), (100, 1, 1))


def test_mocap_transform():
    x = skeleton()
    assert encode(x).shape == (100, 66)
    np.testing.assert_allclose(encode(x), encode(x * 2 + [1, 3, 2]), atol=1e-6)
    rotated = x[:, :, [1, 0, 2]].copy()
    rotated[:, :, 0] *= -1
    np.testing.assert_allclose(encode(x), encode(rotated), atol=1e-6)


def test_gaps_and_causal_history():
    x = skeleton()
    x[37, 3, 1] = np.nan
    x[64, 6] = x[64, 4]
    runs, stats = clean(x, 100)
    assert stats["missing"] == stats["implausible"] == 1
    assert len(runs) == 3
    w = np.array([[2, 5, 6, 4]])
    np.testing.assert_array_equal(
        sequence(np.arange(10)[:, None], w, 4, slice(None)).ravel(), [5, 5, 5, 6]
    )


def test_partitions_and_threshold():
    assert [partition("ui", s) for s in (1, 6, 7, 8, 9, 10)] == ["train"] * 2 + [
        "validation"
    ] * 2 + ["test"] * 2
    assert partition("zen", 1) == "external"
    assert threshold([0, 1, 1], [0.1, 0.3, 0.7]) == 0.3
    assert len(candidates("research")) == 26
