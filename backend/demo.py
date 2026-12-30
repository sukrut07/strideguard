"""Run a local MediaPipe demonstration without assuming a TUG protocol."""

import os
from pathlib import Path

from backend.store import Store
from backend.vision.pose import run


def sample(db: Store):
    if not db.local:
        raise ValueError("Demo requires local storage")
    clip = Path("data/pose_squats.mp4")
    settings = {"mime": "video/mp4", "pose_only": True}
    result = run(str(clip), settings)
    if "summary" not in result:
        raise ValueError(result.get("reason", "No pose results"))
    people = db.rows("patients", "demo", label="Demo · Squat recording")
    person = (
        people[0]
        if people
        else db.save(
            "patients",
            "demo",
            {
                "label": "Demo · Squat recording",
                "history": "Public TensorFlow.js pose_squats.mp4 test recording. No patient history or calibrated walking course.",
            },
        )
    )
    row = db.save(
        "assessments",
        "demo",
        {
            "patient": person["id"],
            "setup": settings,
            "status": "pose only",
            "reviewed": False,
            "result": result,
        },
    )
    db.save_video_file("demo", row["id"], clip)
    return row


if __name__ == "__main__":
    os.environ.setdefault("STRIDEGUARD_DEMO_MODE", "true")
    print(sample(Store())["result"]["summary"])
