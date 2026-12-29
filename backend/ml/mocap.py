"""Optical markers only. World coordinates in metres, vertical axis last."""

import hashlib
import io
import re
from pathlib import Path
from zipfile import ZipFile

import numpy as np
import pandas as pd

from .acquire import FILES, LAB

MARKERS = "LSHO RSHO LASI RASI LKNE RKNE LANK RANK LTOE RTOE".split()
VICON = np.array([10, 17, 24, 25, 29, 35, 31, 37, 33, 39]) - 1
ACTIONS = "squat hurdle inline_lunge side_lunge chair leg_raise abduction extension rotation scaption".split()
RATE = 25


def partition(source, subject):
    if source == "zen":
        return "external"
    if not 1 <= subject <= 10:
        raise ValueError(subject)
    return "train" if subject <= 6 else "validation" if subject <= 8 else "test"


def recordings():
    for variant, name in enumerate(FILES):
        with ZipFile(LAB / (name + ".zip")) as z:
            paths = sorted(
                k
                for k in z.namelist()
                if "/Vicon/Positions/" in k and k.endswith(".txt")
            )
            # Vakanski et al. report both Vicon inline-lunge takes absent for s03.
            expected = {
                f"m{m:02}_s{s:02}" for m in range(1, 11) for s in range(1, 11)
            } - {"m03_s03"}
            if len(paths) != 99 or {Path(k).stem[:7] for k in paths} != expected:
                raise ValueError(len(paths))
            for k in paths:
                m, s = map(int, re.search(r"m(\d+)_s(\d+)", k).groups())
                x = np.loadtxt(io.BytesIO(z.read(k)), dtype=np.float32)
                if x.shape[1] != 117:
                    raise ValueError(k)
                yield (
                    "ui",
                    s,
                    f"ui-{s}-{m}-{variant}",
                    ACTIONS[m - 1],
                    100,
                    x.reshape(-1, 39, 3)[:, VICON] / 1000,
                )
    with ZipFile(LAB / "markers.zip") as z:
        for k in sorted(z.namelist()):
            if not k.lower().endswith(".trc") or "__MACOSX" in k:
                continue
            path = Path(k)
            action = path.stem.lower()
            if not action.startswith(
                ("walk", "run", "squat", "lunges", "highknees", "jumpingjacks", "jog")
            ):
                raise ValueError(k)
            s = int(path.parent.name)
            f = io.BytesIO(z.read(k))
            f.readline()
            f.readline()
            hz, _, frames, markers, unit, *_ = f.readline().decode().split()
            names = f.readline().decode().split()[2:]
            f.readline()
            if unit != "m" or len(names) != int(markers):
                raise ValueError(k)
            cols = [
                2 + 3 * names.index(j) + axis for j in MARKERS for axis in [0, 2, 1]
            ]
            a = pd.read_csv(
                f, sep="\t", header=None, usecols=[1, *cols], dtype=np.float32
            )
            if len(a) != int(frames):
                print("TRC header mismatch", k, "declared", frames, "observed", len(a))
            repeated = a.duplicated()
            if repeated.any():
                print(
                    "Removed exact duplicate timestamps and poses",
                    k,
                    int(repeated.sum()),
                )
                a = a.loc[~repeated]
            if not np.allclose(np.diff(a[1]), 1 / float(hz), atol=0.0001):
                raise ValueError(k)
            yield (
                "zen",
                s,
                f"zen-{s}-{action}",
                action,
                float(hz),
                a[cols].to_numpy().reshape(-1, 10, 3),
            )


def norm(v):
    return np.linalg.norm(v, axis=-1)


def clean(x, hz):
    # Keep temporal gaps explicit. No interpolation across missing frames.
    good = np.isfinite(x).all((1, 2)) & (norm(x) > 0).all(1)
    legs = norm(x[:, 2:6] - x[:, 4:8])
    plausible = ((legs > 0.08) & (legs < 1.2)).all(1)
    ok = good & plausible
    shift = norm(np.diff(x, axis=0)).max(1)
    idx = np.rint(np.arange(0, len(x) - 1, hz / RATE)).astype(int)
    bad = np.cumsum(~ok)
    keep = ok[idx] & (np.diff(bad[idx], prepend=bad[idx[0]]) == 0)
    runs = np.split(
        np.flatnonzero(keep), np.flatnonzero(np.diff(np.flatnonzero(keep)) > 1) + 1
    )
    stats = dict(
        raw=len(x),
        missing=int(sum(~good)),
        implausible=int(sum(good & ~plausible)),
        accepted=int(sum(ok)),
        duplicates=int(sum(shift == 0)),
        near=int(sum((shift > 0) & (shift < 0.001))),
        jumps=int(sum(shift > 0.2)),
        usable=int(sum(keep)),
        quality=float(ok.mean()),
    )
    return [idx[r] for r in runs if len(r)], stats


def angle(a, b, c):
    u, v = a - b, c - b
    return np.arccos(
        np.clip((u * v).sum(-1) / np.maximum(norm(u) * norm(v), 1e-8), -1, 1)
    )


def encode(x):
    # Coordinate rotation about vertical, using pelvis lateral direction.
    pelvis = x[:, 2:4].mean(1)
    lateral = x[:, 3, :2] - x[:, 2, :2]
    lateral = lateral / np.maximum(norm(lateral)[:, None], 1e-6)
    q = x - pelvis[:, None]
    scale = norm(x[:, 2:6] - x[:, 4:8]).mean(1) * 2
    local = (
        np.stack(
            [
                (q[:, :, :2] * lateral[:, None]).sum(-1),
                (q[:, :, :2] * lateral[:, None, ::-1] * [-1, 1]).sum(-1),
                q[:, :, 2],
            ],
            -1,
        )
        / scale[:, None, None]
    )
    shoulder, hip, knee, ankle, toe = np.split(local, 5, axis=1)
    trunk = shoulder.mean(1)
    flex = np.column_stack(
        [angle(hip, knee, ankle), angle(shoulder, hip, knee), angle(knee, ankle, toe)]
    )
    pose = np.column_stack(
        [
            flex,
            abs(flex[:, ::2] - flex[:, 1::2]),
            hip[:, :, 2] - knee[:, :, 2],
            knee[:, :, 0] - ankle[:, :, 0],
            knee[:, :, 1] - ankle[:, :, 1],
            norm(ankle[:, 0] - ankle[:, 1]),
            norm(knee[:, 0] - knee[:, 1]),
            trunk[:, 2] / np.maximum(norm(trunk), 1e-6),
            hip[:, 0, 2] - hip[:, 1, 2],
            shoulder[:, 0, 2] - shoulder[:, 1, 2],
            norm(toe[:, 0] - toe[:, 1]),
            -ankle[:, :, 2],
        ]
    )
    velocity = np.diff(pose[:, :6], axis=0, prepend=pose[:1, :6]) * RATE
    dz = np.diff(pelvis[:, 2], prepend=pelvis[0, 2]) * RATE / scale
    return np.column_stack(
        [
            local.reshape(len(x), 30),
            pose,
            velocity,
            np.diff(velocity, axis=0, prepend=velocity[:1]) * RATE,
            dz,
        ]
    ).astype("f")


def prepare():
    version = hashlib.sha256(
        Path(__file__).read_bytes()
        + str(FILES).encode()
        + (Path(__file__).with_name("acquire.py")).read_bytes()
    ).hexdigest()
    dest = LAB / (version + ".npz")
    if dest.exists():
        print("Using verified input cache", version)
        with np.load(dest) as data:
            return dict(data)
    rows = []
    windows = []
    features = []
    start = 0
    seen = set()
    hashes = set()
    for source, s, r, label, hz, x in recordings():
        fingerprint = hashlib.sha256(x.tobytes()).hexdigest()
        if r in seen or fingerprint in hashes:
            raise ValueError(f"Duplicate {r}")
        seen.add(r)
        hashes.add(fingerprint)
        runs, stats = clean(x, hz)
        for ids in runs:
            f = encode(x[ids])
            if not np.isfinite(f).all():
                raise ValueError(r)
            features.append(f)
            for end in range(15, len(ids), 6):
                windows.append((len(rows), start, start + end, int(ids[end])))
            start += len(f)
        rows.append(
            dict(
                source=source,
                subject=f"{source}-{s}",
                recording=r,
                activity=label,
                split=partition(source, s),
                hz=hz,
                sha256=fingerprint,
                **stats,
            )
        )
        if len(rows) % 10 == 0:
            print(
                f"Processing {len(rows)} recordings | {start:,} samples | {len(windows):,} windows"
            )
    import json

    data = dict(
        features=np.vstack(features),
        windows=np.array(windows),
        records=json.dumps(rows),
        version=version,
    )
    np.savez_compressed(dest.with_suffix(".tmp.npz"), **data)
    dest.with_suffix(".tmp.npz").replace(dest)
    return data
