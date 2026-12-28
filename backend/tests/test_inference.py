from pathlib import Path

import pytest

from backend.vision.pose import run


@pytest.mark.skipif(
    not Path("data/pose_squats.mp4").exists(), reason="Run scripts/assets.sh research"
)
def test_real_clip():
    result = run("data/pose_squats.mp4", {"cue": 0.5, "chair": 0.2, "line": 0.8})
    assert "reason" in result and "metrics" not in result
    assert any(len(f.get("points", [])) == 33 for f in result["frames"])
