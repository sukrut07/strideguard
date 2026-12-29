"""Subject-separated motion capture experiments. No clinical integration."""

import argparse
import hashlib
import json
import subprocess
import sys
import time
from collections import Counter
from pathlib import Path

import numpy as np
import torch
from sklearn import metrics as m
from sklearn.ensemble import ExtraTreesClassifier, HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from torch import nn

from .acquire import LAB
from .exercise import score
from .mocap import prepare


def write(path, value):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(
        json.dumps(value, indent=2, allow_nan=False, default=lambda x: x.item()) + "\n"
    )
    tmp.replace(path)


def threshold(y, p):
    pr, rc, ts = m.precision_recall_curve(y, p)
    f = 2 * pr * rc / (pr + rc + 1e-12)
    return float(ts[np.argmax(np.where(rc >= 0.85, f, -1))])


def metrics(y, p, t):
    r = score(y, p, t)
    r["fpr"] = 1 - r["specificity"]
    r["fnr"] = 1 - r["recall"]
    r["rejection"] = 0
    r["pr_auc"] = m.auc(*m.precision_recall_curve(y, p)[:2][::-1])
    r["ece"] = sum(
        abs(float(np.sum((p - y)[np.minimum(9, (p * 10).astype(int)) == i]))) / len(p)
        for i in range(10)
    )
    return r


def summarize(x):
    return np.hstack(
        [x[:, -1], x.mean(1), x.std(1), np.ptp(x, axis=1), x[:, -1] - x[:, 0]]
    )


def sequence(features, w, n, cols):
    idx = np.maximum(w[:, 1, None], w[:, 2, None] - np.arange(n - 1, -1, -1))
    return features[:, cols][idx]


def candidates(profile):
    trials = [
        ("logistic", 1, "spatial", 0),
        ("extra", 1, "raw", 8),
        ("extra", 1, "spatial", 8),
    ]
    trials += [("extra", 64, kind, 10) for kind in ["raw", "engineered", "all"]]
    if profile != "quick":
        trials += [
            (algo, n, "engineered", depth)
            for algo in ["extra", "xgb"]
            for n in (16, 32, 64, 128)
            for depth in ([5, 10] if profile == "research" else [5])
        ]
    trials += [("mlp", 32, "engineered", 0), ("cnn", 64, "engineered", 0)]
    if profile != "quick":
        trials += [("cnn", 64, "engineered", 1), ("gru", 32, "engineered", 0)]
    return trials


class Temporal(nn.Module):
    def __init__(self, kind, d):
        super().__init__()
        self.kind = kind
        if kind == "gru":
            self.body = nn.GRU(d, 16, batch_first=True)
        elif kind == "cnn":
            self.body = nn.Sequential(
                nn.Conv1d(d, 24, 5, padding=2),
                nn.ReLU(),
                nn.Conv1d(24, 24, 5, padding=2),
                nn.ReLU(),
            )
        else:
            self.body = nn.Sequential(nn.Linear(d, 32), nn.ReLU(), nn.Linear(32, 32))
        self.head = nn.Sequential(
            nn.Dropout(0.15), nn.Linear({"gru": 16, "cnn": 24, "mlp": 32}[kind], 1)
        )

    def forward(self, x):
        if self.kind == "gru":
            z = self.body(x)[1][0]
        elif self.kind == "cnn":
            z = self.body(x.transpose(1, 2)).mean(2)
        else:
            h = self.body[:2](x)
            z = torch.relu(h + self.body[2](h)).mean(1)
        return self.head(z).flatten()


def neural(kind, x, y, v, b, hard, augment, folder, limit):
    torch.manual_seed(17)
    model = Temporal(kind, x.shape[2])
    print(
        kind,
        "CPU | parameters",
        sum(i.numel() for i in model.parameters()),
        "augmentation",
        augment,
    )
    opt = torch.optim.AdamW(model.parameters(), lr=0.002, weight_decay=0.001)
    scheduler = torch.optim.lr_scheduler.ReduceLROnPlateau(opt, patience=3)
    x, v = torch.from_numpy(x), torch.from_numpy(v)
    target = torch.tensor(y, dtype=torch.float32)
    weights = torch.tensor(
        np.where(y, 4.0, np.where(hard, 2.0, 1.0)), dtype=torch.float32
    )
    latest = folder / "last.pt"
    best = folder / "best.pt"
    history = []
    if latest.exists():
        state = torch.load(latest, weights_only=True, map_location="cpu")
        model.load_state_dict(state["net"])
        opt.load_state_dict(state["optimizer"])
        scheduler.load_state_dict(state["scheduler"])
        history = state["history"]
        torch.set_rng_state(state["rng"])
        print("Resuming", latest, len(history))
    batch = 128
    for epoch in range(len(history), limit):
        if (
            history
            and len(history) - 1 - np.argmin([r["val_loss"] for r in history]) >= 10
        ):
            break
        start = time.perf_counter()
        model.train()
        batches = torch.randperm(len(x)).split(batch)
        lr = opt.param_groups[0]["lr"]
        for i, ids in enumerate(batches, 1):
            data = x[ids]
            if augment:
                data = data + 0.02 * torch.randn_like(data)
                if torch.rand(1).item() < 0.5:
                    data = data[:, torch.arange(data.size(1)).sub(1).clamp_min(0)]
            opt.zero_grad()
            loss = nn.functional.binary_cross_entropy_with_logits(
                model(data), target[ids], weight=weights[ids]
            )
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            if i == 1 or i == len(batches):
                print(f"  batch {i}/{len(batches)} weighted loss {loss.item():.5f}")
        model.eval()
        with torch.no_grad():
            p, q = [
                torch.cat([model(a).sigmoid() for a in arr.split(256)]).numpy()
                for arr in (x, v)
            ]
        t = threshold(b, q)
        res = score(b, q, t)
        val = float(m.log_loss(b, q.astype(float)))
        scheduler.step(val)
        elapsed = time.perf_counter() - start
        row = dict(
            epoch=epoch + 1,
            train_loss=float(m.log_loss(y, p.astype(float))),
            val_loss=val,
            train_acc=float(np.mean((p >= t) == y)),
            lr=lr,
            seconds=elapsed,
            **{
                k: float(res[k])
                for k in ("precision", "recall", "f1", "accuracy", "balanced_accuracy")
            },
        )
        improved = not history or val < min(r["val_loss"] for r in history)
        history.append(row)
        print(
            f"Epoch {epoch + 1}/{limit} lr {lr:.5g} loss {row['train_loss']:.4f} val {val:.4f} P {res['precision']:.3f} R {res['recall']:.3f} F1 {res['f1']:.3f} Acc {res['accuracy']:.3f} BA {res['balanced_accuracy']:.3f} {elapsed:.2f}s ETA ≤~{elapsed * (limit - epoch - 1):.0f}s"
        )
        if improved:
            torch.save(model.state_dict(), folder / "pending.pt")
            (folder / "pending.pt").replace(best)
            print("Saved best", best.name, best.stat().st_size, "bytes")
        torch.save(
            dict(
                net=model.state_dict(),
                optimizer=opt.state_dict(),
                scheduler=scheduler.state_dict(),
                history=history,
                rng=torch.get_rng_state(),
            ),
            folder / "pending.pt",
        )
        (folder / "pending.pt").replace(latest)
        print("Checkpoint", latest.name)
    model.load_state_dict(torch.load(best, weights_only=True))
    model.eval()

    @torch.no_grad()
    def predict(a):
        return torch.cat(
            [model(z).sigmoid() for z in torch.from_numpy(a).split(256)]
        ).numpy()

    return model, predict, history


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument(
        "--profile", choices=["quick", "standard", "research"], default="standard"
    )
    cli.add_argument("--live", action="store_true")
    cli.add_argument(
        "--resume",
        action="store_true",
        help="Reuse completed study with identical data and code",
    )
    args = cli.parse_args()
    torch.set_num_threads(2)
    print("01 / DATASET ENGINE")
    data = prepare()
    records = json.loads(str(data["records"]))
    w = data["windows"]
    features = data["features"]
    meta = [records[i] for i in w[:, 0]]
    y = np.array([int(r["activity"] == "squat") for r in meta])
    subjects = np.array([r["subject"] for r in meta])
    actions = np.array([r["activity"] for r in meta])
    parts = {
        k: np.array([r["split"] == k for r in meta])
        for k in ["train", "validation", "test", "external"]
    }
    if not np.all(sum(parts.values()) == 1) or any(
        len(set(subjects[i]) & set(subjects[j]))
        for i in parts.values()
        for j in parts.values()
        if i is not j
    ):
        raise ValueError("Leakage")
    fingerprint = hashlib.sha256(
        (str(data["version"]) + args.profile).encode()
        + Path(__file__).read_bytes()
        + Path(__file__).with_name("boost.py").read_bytes()
        + Path(__file__).with_name("lab_report.py").read_bytes()
        + (LAB.parents[1] / "web/tests/mocap.mjs").read_bytes()
        + w.tobytes()
    ).hexdigest()
    out = LAB / fingerprint[:14]
    out.mkdir(exist_ok=True)
    print("Subject and recording split verified", out)
    if args.resume and (out / "evaluation.json").exists():
        cached = json.loads((out / "evaluation.json").read_text())
        if "failed" in cached and (out / "classifier.onnx").exists():
            print("Completed study, saved evaluation only", out, cached["failed"])
            return
    audit = {}
    for key, mask in parts.items():
        rows = [r for r in records if r["split"] == key]
        audit[key] = dict(
            subjects=sorted(set(subjects[mask].tolist())),
            recordings=len(rows),
            windows=int(sum(mask)),
            classes=Counter(actions[mask].tolist()),
            **{
                k: sum(r[k] for r in rows)
                for k in [
                    "raw",
                    "accepted",
                    "usable",
                    "missing",
                    "implausible",
                    "duplicates",
                    "near",
                    "jumps",
                ]
            },
        )
        print(key, audit[key])
    write(
        out / "audit.json",
        dict(summary=audit, records=records, fingerprint=fingerprint),
    )
    train, val = parts["train"], parts["validation"]
    a, b = y[train], y[val]
    columns = {
        "raw": slice(0, 30),
        "spatial": slice(30, -13),
        "engineered": slice(30, None),
        "all": slice(None),
    }
    trials = candidates(args.profile)
    hard = np.zeros(len(a), bool)
    results = []
    leader = 0
    native = True
    print("02 / OPTIMIZATION • CPU • seed 17")
    for i, (kind, n, mode, depth) in enumerate(trials):
        folder = out / str(i)
        folder.mkdir(exist_ok=True)
        if args.live:
            print("[" + "=" * i + "." * (len(trials) - i) + "]", i, "completed")
        print(f"Trial {i + 1}/{len(trials)}", kind, n, mode, depth)
        x, v = [
            sequence(features, w[group], n, columns[mode]) for group in (train, val)
        ]
        mu = x.mean((0, 1))
        sd = x.std((0, 1)).clip(0.0001)
        x, v = [(z - mu) / sd for z in (x, v)]
        neural_net = kind in ("cnn", "gru", "mlp")
        history = []
        if kind == "xgb" and native:
            model = folder / "boost.ubj"

            def predict(z, folder=folder, depth=depth, **training):
                request = folder / "request.npz"
                np.savez(request, v=summarize(z), **training)
                try:
                    subprocess.run(
                        [
                            sys.executable,
                            "-m",
                            "backend.ml.boost",
                            str(folder),
                            str(depth),
                        ],
                        check=True,
                    )
                    return np.load(folder / "prediction.npy")
                finally:
                    request.unlink(missing_ok=True)

            try:
                q = predict(
                    v,
                    x=summarize(x),
                    y=a,
                    weight=np.where(a, 4.0, np.where(hard, 2.0, 1.0)),
                )
            except subprocess.CalledProcessError as err:
                print("XGBoost failed", err, "using histogram boosting instead")
                native = False
        if kind == "xgb" and not native:
            kind = "hist"
        if neural_net:
            model, predict, history = neural(
                kind,
                x,
                a,
                v,
                b,
                hard,
                depth == 1,
                folder,
                {"quick": 3, "standard": 25, "research": 100}[args.profile],
            )
        elif kind != "xgb":
            model = {
                "logistic": LogisticRegression(max_iter=500),
                "extra": ExtraTreesClassifier(
                    n_estimators=48, max_depth=depth, n_jobs=2, random_state=17
                ),
                "hist": HistGradientBoostingClassifier(
                    max_iter=60, max_depth=depth, early_stopping=False, random_state=17
                ),
            }[kind]

            def design(z):
                return z[:, 0] if z.shape[1] == 1 else summarize(z)

            model.fit(
                design(x), a, sample_weight=np.where(a, 4.0, np.where(hard, 2.0, 1.0))
            )

            def predict(z, model=model):
                return model.predict_proba(design(z))[:, 1]

        if i == 0:
            hard = (predict(x) >= 0.5) & (a == 0)
            np.savez_compressed(
                out / "hard.npz", windows=w[train][hard], actions=actions[train][hard]
            )
            print(
                "Mined training negatives",
                sum(hard),
                Counter(actions[train][hard].tolist()),
            )
        if kind != "xgb":
            q = predict(v)
        t = threshold(b, q)
        if i == 0:
            baseline = (predict, mu, sd, columns[mode], t)
        result = dict(
            kind=kind,
            length=n,
            features=mode,
            depth=depth if not neural_net else None,
            augmentation=neural_net and depth == 1,
            threshold=t,
            validation=metrics(b, q, t),
            history=history,
        )
        results.append(result)
        write(out / "study.json", results)
        res = result["validation"]
        print(
            f"Validation P {res['precision']:.4f} R {res['recall']:.4f} F1 {res['f1']:.4f} threshold {t:.5f}"
        )
        if i == 0 or res["f1"] > results[leader]["validation"]["f1"]:
            leader = i
            winner = (model, predict, mu, sd, n, mode, t)
            print("New best trial", i + 1)
    model, predict, mu, sd, n, mode, t = winner
    print("03 / FROZEN MODEL", leader + 1, trials[leader], t)
    from .lab_report import evaluate

    evaluate(
        out,
        baseline,
        w,
        features,
        y,
        subjects,
        actions,
        parts,
        results,
        leader,
        model,
        predict,
        mu,
        sd,
        n,
        columns[mode],
        t,
        audit,
        args.profile,
    )


if __name__ == "__main__":
    main()
