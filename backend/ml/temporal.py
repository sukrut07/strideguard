"""Offline comparison on licensed optical windows only. Never writes model weights."""

import json
import time

import numpy as np
import torch
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, confusion_matrix
from torch import nn

from .lab import sequence, threshold
from .mocap import prepare


def check_groups(records):
    for field in ("subject", "recording", "sha256"):
        groups = {}
        for r in records:
            key = r[field]
            if not key or groups.setdefault(key, r["split"]) != r["split"]:
                raise ValueError(f"Missing or overlapping {field}")


class Last(nn.Module):
    def forward(self, result):
        return result[0][:, -1]


class Channels(nn.Module):
    def forward(self, x):
        return x.transpose(1, 2)


def compare():
    torch.set_num_threads(2)
    torch.manual_seed(17)
    data = prepare()
    records = json.loads(str(data["records"]))
    check_groups(records)
    w = data["windows"]
    meta = [records[i] for i in w[:, 0]]
    actions = np.array([r["activity"] for r in meta])
    train, valid, test, external = [
        np.array([r["split"] == name for r in meta])
        for name in ("train", "validation", "test", "external")
    ]
    y = torch.tensor((actions == "squat").astype("float32"))
    raw = sequence(data["features"], w, 16, slice(30, 36))
    x = torch.from_numpy(
        (raw - raw[train].mean((0, 1))) / raw[train].std((0, 1)).clip(1e-5)
    )
    distance = x.abs().amax((1, 2)).numpy()
    accepted = distance <= np.quantile(distance[train], 0.995)
    models = {
        "MLP": nn.Sequential(
            nn.Flatten(),
            nn.Linear(96, 48),
            nn.ReLU(),
            nn.Linear(48, 24),
            nn.ReLU(),
            nn.Linear(24, 1),
        ),
        "TCN": nn.Sequential(
            Channels(),
            nn.Conv1d(6, 24, 5),
            nn.ReLU(),
            nn.Conv1d(24, 24, 5, dilation=2),
            nn.ReLU(),
            nn.AdaptiveAvgPool1d(1),
            nn.Flatten(),
            nn.Linear(24, 1),
        ),
        "GRU": nn.Sequential(nn.GRU(6, 24, batch_first=True), Last(), nn.Linear(24, 1)),
    }
    for name, model in models.items():
        opt = torch.optim.Adam(model.parameters(), lr=0.003)
        weights = torch.ones_like(y)
        weights[y == 1] = (1 / y[train].mean() - 1).sqrt()
        ids = torch.tensor(np.flatnonzero(train))
        for epoch in range(8):
            for idx in ids[torch.randperm(len(ids))].split(128):
                loss = nn.functional.binary_cross_entropy_with_logits(
                    model(x[idx]).flatten(), y[idx], weight=weights[idx]
                )
                opt.zero_grad()
                loss.backward()
                opt.step()
            if epoch == 3:
                with torch.no_grad():
                    hard = ids[(model(x[ids]).flatten() > 0) & (y[ids] == 0)]
                    weights[hard] = 2
        with torch.inference_mode():
            logits = torch.cat([model(b) for b in x.split(512)]).numpy()
            sample = x[:1]
            model(sample)
            start = time.perf_counter()
            for _ in range(500):
                model(sample)
            latency = (time.perf_counter() - start) * 2000
        cal = valid & accepted
        p = LogisticRegression().fit(logits[cal], y[cal]).predict_proba(logits)[:, 1]
        t = threshold(y[cal].numpy(), p[cal])
        for split, mask in (("test", test), ("external", external)):
            use = mask & accepted
            predicted = p >= t
            tn, fp, fn, tp = confusion_matrix(
                y[use], predicted[use], labels=[0, 1]
            ).ravel()
            print(
                name,
                split,
                "threshold, us, coverage, precision, recall, F1, specificity, Brier",
                np.round(
                    [
                        t,
                        latency,
                        use.sum() / mask.sum(),
                        tp / max(tp + fp, 1),
                        tp / (tp + fn),
                        2 * tp / (2 * tp + fp + fn),
                        tn / (tn + fp),
                        brier_score_loss(y[use], p[use]),
                    ],
                    4,
                ),
                [int(n) for n in (tn, fp, fn, tp)],
                flush=True,
            )
            for a in sorted(set(actions[mask])):
                group = use & (actions == a)
                print(
                    a,
                    int(predicted[group].sum()),
                    int(group.sum()),
                    int((mask & (actions == a)).sum()),
                )


if __name__ == "__main__":
    compare()
