import hashlib
import os
import tempfile
from contextlib import ExitStack
from pathlib import Path
from urllib.request import urlopen

import av
import cv2
import mediapipe as mp
import numpy as np

from backend.biomechanics.tug import analyse


def _resolve_model() -> Path:
    configured = os.getenv("POSE_MODEL_PATH", "").strip()
    if configured:
        return Path(configured)
    here = Path(__file__).resolve()
    for candidate in (
        Path("data/pose.task"),
        here.parents[1] / "data/pose.task",
        here.parents[2] / "data/pose.task",
    ):
        if candidate.is_file():
            return candidate
    if os.getenv("VERCEL"):
        return Path(tempfile.gettempdir()) / "strideguard-pose-full-v1.task"
    return Path("data/pose.task")


MODEL = _resolve_model()


def ensure_model() -> Path:
    if MODEL.is_file() or not os.getenv("VERCEL") or os.getenv("POSE_MODEL_PATH"):
        return MODEL
    url = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task"
    with urlopen(url, timeout=20) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != "5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1":
        raise ValueError("Pose model checksum mismatch")
    with tempfile.NamedTemporaryFile(dir=MODEL.parent, delete=False) as tmp:
        tmp.write(data)
    Path(tmp.name).replace(MODEL)
    return MODEL



_ROTATE_CODES = {
    90: cv2.ROTATE_90_CLOCKWISE,
    180: cv2.ROTATE_180,
    270: cv2.ROTATE_90_COUNTERCLOCKWISE,
}


def _stream_rotation(stream) -> int:
    meta_rot = stream.metadata.get("rotate") if getattr(stream, "metadata", None) else None
    if meta_rot is not None:
        try:
            return int(round(float(meta_rot))) % 360
        except (TypeError, ValueError):
            pass
    for sd in getattr(stream, "side_data", ()) or ():
        if "DISPLAYMATRIX" in str(getattr(sd, "type", "")).upper():
            angle = getattr(sd, "angle", None)
            if angle is not None:
                try:
                    return int(round(-float(angle))) % 360
                except (TypeError, ValueError):
                    pass
    return 0


def _apply_rotation(rgb: np.ndarray, degrees: int) -> np.ndarray:
    code = _ROTATE_CODES.get(degrees % 360)
    if code is None:
        return rgb
    return np.ascontiguousarray(cv2.rotate(rgb, code))


def features(points, w, h):
    p = np.asarray(points, dtype=float)
    if p.shape != (33, 4) or not np.isfinite(p).all():
        return {}
    required = p[[0, 11, 12, 23, 24, 25, 26, 27, 28]]
    if (
        np.any((required[:, 3] < 0.55) | (required[:, 3] > 1))
        or np.any((required[:, :2] < 0) | (required[:, :2] > 1))
    ):
        return {}
    xy = p[:, :2] * [w, h]
    hips = xy[23:25].mean(0)
    trunk = hips - xy[11:13].mean(0)
    if np.linalg.norm(trunk) < 1:
        return {}
    angles = []
    for i in [23, 24]:
        a, b = xy[i] - xy[i + 2], xy[i + 4] - xy[i + 2]
        if min(np.linalg.norm(a), np.linalg.norm(b)) < 1:
            return {}
        angles.append(
            np.degrees(
                np.arccos(
                    np.clip(
                        a @ b / max(np.linalg.norm(a) * np.linalg.norm(b), 1e-6), -1, 1
                    )
                )
            )
        )
    return {
        "x": float(hips[0] / w),
        "knee": round(float(np.mean(angles)), 2),
        "tilt": round(float(np.degrees(np.arctan2(abs(trunk[0]), trunk[1]))), 2),
        "feet": float(p[27, 0] - p[28, 0]),
    }


def run(path, setup):
    vision = mp.tasks.vision
    frames = []
    detector = None
    with (
        av.open(
            path,
            format={
                "video/mp4": "mov",
                "video/quicktime": "mov",
                "video/webm": "matroska",
            }.get(setup.get("mime")),
            options={"protocol_whitelist": "file"},
        ) as container,
        ExitStack() as stack,
    ):
        if not container.streams.video:
            return {"reason": "No video stream found"}
        stream = container.streams.video[0]
        if stream.width * stream.height > 9000000:
            raise ValueError("Resolution")
        stream_rot = _stream_rotation(stream)
        reference = None
        origin = 0.0
        for number, f in enumerate(container.decode(stream)):
            if number > 24000 or f.width * f.height > 9000000:
                raise ValueError("Decode budget exceeded")
            if f.time is None:
                raise ValueError("Missing timestamps")
            if not frames:
                origin = f.time
            t = round(f.time - origin, 4)
            if frames and t < frames[-1]["t"]:
                return {"reason": "Non-monotonic timestamps", "frames": frames}
            if frames and t - frames[-1]["t"] < 0.049:
                continue
            if t > 90:
                return {"reason": "Limit recording to 90 seconds", "frames": frames}
            rgb = f.to_ndarray(format="rgb24")
            # PyAV reports counterclockwise display rotation. The OpenCV
            # mapping below takes clockwise degrees.
            frame_rot = -getattr(f, "rotation", 0) or stream_rot
            if frame_rot:
                rgb = _apply_rotation(rgb, int(round(frame_rot)))
            h, w = rgb.shape[:2]
            if w > 960:
                rgb = cv2.resize(rgb, (960, round(960 * h / w)))
                h, w = rgb.shape[:2]
            gray = cv2.cvtColor(cv2.resize(rgb, (240, 135)), cv2.COLOR_RGB2GRAY)
            if reference is None:
                reference = gray.astype("float32")
            shift, response = cv2.phaseCorrelate(reference, gray.astype("float32"))
            frame = {"t": t}
            frames.append(frame)
            if response > 0.25 and np.linalg.norm(shift) > 5:
                return {
                    "reason": "Camera moved. Use a fixed support.",
                    "frames": frames,
                }
            if gray.mean() <= 35:
                frame["dark"] = True
                continue
            if detector is None:
                opts = vision.PoseLandmarkerOptions(
                    base_options=mp.tasks.BaseOptions(model_asset_path=str(ensure_model())),
                    running_mode=vision.RunningMode.VIDEO,
                    num_poses=2,
                )
                detector = stack.enter_context(vision.PoseLandmarker.create_from_options(opts))
            poses = detector.detect_for_video(
                mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), round(t * 1000)
            ).pose_landmarks
            if len(poses) > 1:
                return {
                    "reason": "Multiple people detected. Reframe while keeping supervision.",
                    "frames": frames,
                }
            if len(poses) == 1:
                points = [
                    [
                        round(v, 4)
                        for v in (
                            landmark.x,
                            landmark.y,
                            landmark.z,
                            landmark.visibility,
                        )
                    ]
                    for landmark in poses[0]
                ]
                if len(points) == 33 and np.isfinite(points).all():
                    frame.update(points=points, **features(points, w, h))
    if frames and sum(bool(f.get("dark")) for f in frames) > 0.1 * len(frames):
        return {
            "frames": frames,
            "reason": "Low light. Increase even lighting and repeat.",
        }
    if setup.get("pose_only"):
        usable = [f for f in frames if "knee" in f]
        if not usable:
            return {"reason": "No usable geometry", "frames": frames}
        low = min(usable, key=lambda f: f["knee"])
        high = max(usable, key=lambda f: f["knee"])
        tilt = max(usable, key=lambda f: f["tilt"])
        return {
            "frames": frames,
            "summary": {
                "samples": len(frames),
                "detected": sum(len(f.get("points", [])) == 33 for f in frames),
                "usable": len(usable),
                "low": low["knee"],
                "high": high["knee"],
                "tilt": tilt["tilt"],
            },
            "events": {
                "Minimum knee angle": low["t"],
                "Maximum knee angle": high["t"],
                "Peak trunk tilt": tilt["t"],
            },
        }
    return {**analyse(frames, setup), "frames": frames}
