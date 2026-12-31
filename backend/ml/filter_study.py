"""Pipe licensed validation knee coordinates to the browser filter benchmark."""

import json

from .mocap import prepare


def sequences(data):
    records = json.loads(str(data["records"]))
    # Window start is constant within each uninterrupted segment.
    ends = {}
    for rec, start, end, _ in data["windows"]:
        if records[rec]["split"] == "validation":
            ends[start] = end
    for start, end in ends.items():
        for col in (14, 17):
            yield data["features"][start : end + 1, col].tolist()


if __name__ == "__main__":
    import contextlib
    import sys

    with contextlib.redirect_stdout(sys.stderr):
        data = prepare()
    print(json.dumps(list(sequences(data)), allow_nan=False))
