"""Disposable silent FFmpeg fixtures through the upload probe and production sampler."""

import shutil
import subprocess

import numpy as np
import pytest
from fastapi import HTTPException

from backend.main import _probe_video
from backend.vision import pose


def ffmpeg(*args):
    if not shutil.which("ffmpeg"):
        pytest.skip("Install FFmpeg for the mobile fixture matrix")
    return subprocess.run(
        ["ffmpeg", "-nostdin", "-loglevel", "error", *map(str, args)],
        capture_output=True,
        check=True,
        timeout=30,
    ).stdout


@pytest.mark.parametrize(
    "extension,codec,size",
    [
        ("mp4", "libx264", "64x48"),
        ("mp4", "libx264", "1920x1080"),
        ("mov", "libx264", "360x640"),
        ("mov", "libx265", "320x240"),
        ("webm", "libvpx", "640x360"),
        ("webm", "libvpx-vp9", "360x640"),
    ],
)
def test_silent_mobile_containers(tmp_path, extension, codec, size):
    path = tmp_path / ("fixture." + extension)
    mime = {"mp4": "video/mp4", "webm": "video/webm", "mov": "video/quicktime"}[
        extension
    ]
    ffmpeg(
        "-f",
        "lavfi",
        "-i",
        f"color=black:size={size}:rate=30:duration=0.5",
        "-an",
        "-c:v",
        codec,
        path,
    )
    _probe_video(path, mime)
    result = pose.run(str(path), {"mime": mime, "pose_only": True})
    assert "Low light" in result["reason"]
    assert [f["t"] for f in result["frames"]] == pytest.approx(
        [n / 30 for n in range(0, 15, 2)], abs=0.001
    )
    assert all("knee" not in f for f in result["frames"])


def test_vfr(tmp_path):
    path = tmp_path / "vfr.mp4"
    ffmpeg(
        "-f",
        "lavfi",
        "-i",
        "color=black:size=320x240:rate=30:duration=0.5",
        "-vf",
        r"select=eq(n\,0)+eq(n\,3)+eq(n\,9)+eq(n\,12)",
        "-fps_mode",
        "vfr",
        "-c:v",
        "libx264",
        path,
    )
    result = pose.run(str(path), {"mime": "video/mp4"})
    assert [f["t"] for f in result["frames"]] == [0, 0.1, 0.3, 0.4]


@pytest.mark.parametrize("degrees", [90, 180, 270])
def test_display_matrix(tmp_path, degrees, monkeypatch):
    src = tmp_path / "source.mp4"
    rotated = tmp_path / "rotated.mov"
    ffmpeg(
        "-f",
        "lavfi",
        "-i",
        "color=black:size=320x240:duration=0.1",
        "-vf",
        "drawbox=x=0:y=0:w=60:h=60:color=white:t=fill",
        "-c:v",
        "libx264",
        src,
    )
    ffmpeg("-display_rotation", degrees, "-i", src, "-c", "copy", rotated)
    _probe_video(rotated, "video/quicktime")
    reference = ffmpeg(
        "-i", rotated, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"
    )
    seen = []
    resize = pose.cv2.resize

    def capture(rgb, *args, **kwargs):
        seen.append(rgb.copy())
        return resize(rgb, *args, **kwargs)

    monkeypatch.setattr(pose.cv2, "resize", capture)
    pose.run(str(rotated), {"mime": "video/quicktime"})
    expected = (240, 320, 3) if degrees == 180 else (320, 240, 3)
    assert seen[0].shape == expected
    assert (
        np.mean(
            np.abs(
                seen[0].astype(float)
                - np.frombuffer(reference, dtype=np.uint8).reshape(expected)
            )
        )
        < 2
    )


def test_empty_truncated_and_unsupported(tmp_path):
    path = tmp_path / "broken.mp4"
    for data in [b"", b"\x00\x00\x00\x18ftypisom" + bytes(48)]:
        path.write_bytes(data)
        with pytest.raises(HTTPException) as error:
            _probe_video(path, "video/mp4")
        assert error.value.status_code == 415
    with pytest.raises(HTTPException) as error:
        _probe_video(path, "video/unknown")
    assert error.value.status_code == 415


def test_degenerate_geometry():
    points = [[0.5, 0.5, 0, 0.99] for _ in range(33)]
    assert pose.features(points, 1280, 720) == {}
    assert pose.features(points[:15], 1280, 720) == {}
    points[25][0] = float("nan")
    assert pose.features(points, 1280, 720) == {}


def test_audio_only_long_video_and_temp_cleanup(tmp_path, monkeypatch):
    import json
    import tempfile

    from fastapi.testclient import TestClient

    from backend.main import app, store

    audio_only = tmp_path / "audio.mp4"
    ffmpeg(
        "-f",
        "lavfi",
        "-i",
        "anullsrc=r=44100:cl=mono",
        "-t",
        "0.3",
        "-c:a",
        "aac",
        audio_only,
    )
    with pytest.raises(HTTPException) as err:
        _probe_video(audio_only, "video/mp4")
    assert err.value.status_code == 415

    long_vid = tmp_path / "long.mp4"
    ffmpeg(
        "-f",
        "lavfi",
        "-i",
        "color=black:size=64x48:rate=2:duration=92",
        "-an",
        "-c:v",
        "libx264",
        long_vid,
    )
    with pytest.raises(HTTPException) as err2:
        _probe_video(long_vid, "video/mp4")
    assert err2.value.status_code == 422

    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    monkeypatch.setenv("STRIDEGUARD_ENV", "development")
    monkeypatch.setenv("STRIDEGUARD_DEMO_MODE", "true")
    monkeypatch.setenv("STRIDEGUARD_LOCAL_DIR", str(tmp_path / "store"))
    monkeypatch.setenv("TMPDIR", str(tmp_path / "tmp"))
    (tmp_path / "tmp").mkdir()
    monkeypatch.setattr(tempfile, "tempdir", str(tmp_path / "tmp"))
    store.cache_clear()
    setup = json.dumps(
        {
            "consent": True,
            "supervised": True,
            "context": dict(
                test="TUG",
                consent=True,
                supervised=True,
                suitable=True,
                confirmed=True,
                standard=True,
                verified=True,
                quality="Visible",
                camera="Side",
                pain="Unknown",
                fatigue="Unknown",
                aid="None",
                footwear="Shoes",
                changes="None",
                seconds=12,
                processing=True,
                retention=True,
            ),
            "measured": True,
            "older": False,
            "chair": 0.2,
            "line": 0.8,
            "cue": 1.0,
        }
    )
    with TestClient(app, base_url="http://localhost:8000") as c:
        p = c.post("/patients", json={"label": "CleanupTest"}).json()
        res = c.post(
            f"/patients/{p['id']}/visits",
            files={"file": ("bad.mp4", audio_only.read_bytes(), "video/mp4")},
            data={"setup": setup},
        )
        assert res.status_code == 415
    assert list((tmp_path / "tmp").glob("*.upload")) == []
    store.cache_clear()
