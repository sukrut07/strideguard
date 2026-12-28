import numpy as np
import pytest

pytest.importorskip("sklearn")
from backend.ml.exercise import ROOT, WINDOW, features, load, split  # noqa: E402


@pytest.mark.skipif(
    not (ROOT / "data/training/kaggle.zip").exists(), reason="requires local source"
)
def test_purged_blocks():
    x, labels = load()
    groups = [np.concatenate(group) for group in split(labels)]
    assert len(groups[-1]) == 6208
    for i, g in enumerate(groups):
        for h in groups[i + 1 :]:
            assert set(map(tuple, x[g])).isdisjoint(map(tuple, x[h]))
            assert np.min(np.diff(np.sort(np.concatenate([g, h])))) > 0
            for label in np.unique(labels):
                z = np.sort(
                    np.concatenate([g[labels[g] == label], h[labels[h] == label]])
                )
                transitions = np.diff(np.isin(z, g))
                assert np.all(np.diff(z)[transitions] > WINDOW)


def test_causal_window():
    x = np.random.default_rng(42).uniform(0, 180, (WINDOW + 10, 5))
    z = features(x)
    np.testing.assert_allclose(z[-1], features(x[-WINDOW:])[-1])
    np.testing.assert_allclose(z[:-1], features(x[:-1]))
    assert np.isfinite(features(np.zeros_like(x))).all()
