import itertools

import numpy as np


def _median3(values):
    """Three-sample median with reflected endpoints."""
    windows = np.lib.stride_tricks.sliding_window_view(np.pad(values, 1, mode="edge"), 3)
    return np.median(windows, axis=1)


def _peaks(values, prominence):
    """Local maxima with sufficient drop on both sides before a higher peak."""
    for start in np.flatnonzero(np.diff(values) > 0) + 1:
        height = values[start]
        end = start
        while end + 1 < len(values) and values[end + 1] == height:
            end += 1
        if end + 1 == len(values) or values[end + 1] > height:
            continue
        for side in (values[:start][::-1], values[end + 1:]):
            for sample in side:
                if sample > height or height - sample >= prominence:
                    break
            if height - sample < prominence:
                break
        else:
            yield (start + end) // 2


def analyse(frames, setup):
    def reject(reason):
        return {"reason": reason}

    if len(frames) < 20:
        return reject("Recording too short")
    t = np.array([f["t"] for f in frames], dtype=float)
    if np.any(np.diff(t) < 0):
        return reject("Non-monotonic timestamps")
    if abs(setup["line"] - setup["chair"]) < 0.3:
        return reject("Check chair and turn line calibration")
    cue = setup["cue"]
    if cue < 0.4 or cue < t[0] or cue >= t[-1] or np.max(np.diff(t)) > 0.25:
        return reject("Check Go time and frame gaps")
    valid = np.array(
        [all(k in f for k in ("x", "tilt", "knee", "feet")) for f in frames]
    )
    if (
        valid.sum() < 2
        or valid.mean() < 0.9
        or not valid[0]
        or not valid[-1]
        or np.diff(t[valid]).max() > 0.25
    ):
        return reject("Insufficient continuous full-body visibility")

    def series(key):
        return _median3(
            np.interp(
                t, t[valid], [f[key] for f, ok in zip(frames, valid, strict=True) if ok]
            )
        )

    x = (series("x") - setup["chair"]) / (setup["line"] - setup["chair"])
    knee = series("knee")
    pre = t <= cue
    if not np.any(pre) or np.max(abs(x[pre])) > 0.12 or np.max(knee[pre]) > 135:
        return reject("Start seated at chair and verify the Go timestamp")
    if np.max(abs(np.diff(x))) > 0.16 or x.max() > 1.25 or x.min() < -0.18:
        return reject("Tracking discontinuity or inaccurate markers")
    events = {"Seated": cue}
    i = np.searchsorted(t, cue)
    # Require sustained transitions across at least 0.12s and 2 samples where available.
    for label, mask in [
        ("Standing", knee > 150),
        ("Outbound", x > 0.13),
        ("Turning", x >= 0.9),
        ("Returning", x < 0.89),
        ("Sitting", (x < 0.13) & (knee < 145)),
        ("Seated again", (abs(x) < 0.12) & (knee < 130)),
    ]:
        while i < len(t):
            end_idx = max(i + 2, int(np.searchsorted(t, t[i] + 0.12)))
            if (
                valid[i]
                and mask[i]
                and t[-1] - t[i] >= 0.12
                and end_idx <= len(t)
                and mask[i:end_idx].all()
            ):
                break
            i += 1
        if i >= len(t):
            return reject("Could not verify phase: " + label)
        events[label] = float(t[i])
    if (
        x[(t >= events["Turning"]) & (t <= events["Returning"])].max() < 0.96
        or np.max(knee[i:]) > 145
        or np.max(abs(x[i:])) > 0.14
    ):
        return reject("Confirm line reached and remain seated at end")
    _, stand, out, turn, back, sit, end = events.values()
    if min(turn - out, sit - back) < 0.8 or back - turn < 0.25:
        return reject("Implausible phase timings")
    metrics = {
        "TUG (s)": end - cue,
        "Turn zone (s)": back - turn,
        "Cue to standing (s)": stand - cue,
        "Peak trunk tilt (°)": max(series("tilt")[(t >= cue) & (t <= end)]),
    }
    first = np.where((t >= cue) & (knee > np.median(knee[t <= cue]) + 10))[0]
    if first.size:
        metrics["Rise onset delay (s)"] = t[first[0]] - cue
    intervals = []
    speeds = []
    for start, stop, direction in [(out, turn, 1), (back, sit, -1)]:
        idx = np.where((t >= start) & (t < stop) & (x >= 0.15) & (x <= 0.85))[0]
        if len(idx) < 6:
            continue
        span = x[idx[-1]] - x[idx[0]]
        if (
            direction * span > 0.55
            and (direction * np.diff(x[idx]) < -0.025).mean() < 0.1
        ):
            speeds.append(3 * abs(span) / (t[idx[-1]] - t[idx[0]]))
        if not valid[idx].all():
            continue
        signal = series("feet")[idx]
        peaks = sorted(
            (j, s) for s in [-1, 1] for j in _peaks(signal * s, prominence=0.035)
        )
        for (a, left), (b, r) in itertools.pairwise(peaks):
            dt = t[idx[b]] - t[idx[a]]
            if left != r and 0.25 <= dt <= 1.6:
                intervals.append((r * direction, dt))
    if len(speeds) == 2:
        metrics["Mean walking speed (m/s)"] = np.mean(speeds)
    sides = [[v for side, v in intervals if side == s] for s in (-1, 1)]
    if min(map(len, sides)) >= 3:
        steps = sides[0] + sides[1]
        metrics.update(
            {
                "Cadence (steps/min)": 60 / np.mean(steps),
                "Step time CV (%)": 100 * np.std(steps) / np.mean(steps),
                "Step asymmetry (%)": 100
                * abs(np.mean(sides[0]) - np.mean(sides[1]))
                / np.mean(steps),
            }
        )
    return {
        "events": events,
        "metrics": {k: round(float(v), 3) for k, v in metrics.items()},
    }
