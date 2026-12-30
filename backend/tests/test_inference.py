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


@pytest.mark.parametrize("condition", ["dark", "moving"])
def test_camera_rejection(tmp_path, condition):
    import av
    import numpy as np

    path = tmp_path / "edge.mp4"
    image = np.random.default_rng(8).integers(0, 256, (270, 480, 3), dtype=np.uint8)
    with av.open(str(path), "w") as out:
        stream = out.add_stream("mpeg4", rate=15)
        stream.width = 480
        stream.height = 270
        for i in range(8):
            pixels = (
                np.zeros_like(image)
                if condition == "dark"
                else np.roll(image, 20 * i, axis=1)
            )
            for packet in stream.encode(
                av.VideoFrame.from_ndarray(pixels, format="rgb24")
            ):
                out.mux(packet)
        for packet in stream.encode():
            out.mux(packet)
    result = run(
        str(path), {"cue": 0.5, "chair": 0.2, "line": 0.8, "mime": "video/mp4"}
    )
    assert ("Low light" if condition == "dark" else "Camera moved") in result["reason"]


@pytest.mark.skipif(
    not Path("data/pose_squats.mp4").exists(), reason="Requires research clip"
)
def test_demo_summary(tmp_path, monkeypatch):
    from backend.demo import sample
    from backend.store import Store

    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    monkeypatch.setenv("STRIDEGUARD_ENV", "development")
    monkeypatch.setenv("STRIDEGUARD_DEMO_MODE", "true")
    monkeypatch.setenv("STRIDEGUARD_LOCAL_DIR", str(tmp_path))
    db = Store()
    visit = sample(db)
    result = visit["result"]
    summary = result["summary"]
    assert 0 < summary["usable"] <= summary["detected"] <= summary["samples"]
    assert "metrics" not in result and visit["status"] == "pose only"
    assert summary["low"] == min(f["knee"] for f in result["frames"] if "knee" in f)
