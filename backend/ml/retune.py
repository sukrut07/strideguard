"""Offline squat recognition experiments. Never overwrite deployed weights."""

import copy
import json

import numpy as np
import torch
from torch import nn

from .exercise import ROOT, features, load, split
from .lab import LAB, metrics, prepare, sequence, threshold, write


def fit(name, model, x, y, epochs, rate, initial=None):
    optimizer = torch.optim.AdamW(model.parameters(), lr=rate)
    gen = torch.Generator().manual_seed(17)
    loss = nn.BCEWithLogitsLoss(pos_weight=torch.tensor(2.0))

    @torch.no_grad()
    def predict(i):
        model.eval()
        return torch.cat(
            [model(z).flatten().sigmoid() for z in x[i].split(256)]
        ).numpy()

    def evaluate(i, cutoff):
        return metrics(y[i], predict(i), cutoff)

    best = None
    history = []
    for epoch in range(epochs + 1):
        if epoch:
            model.train()
            for idx in torch.randperm(len(y[0]), generator=gen).split(128):
                z = x[0][idx]
                if name == "angles":
                    z = z + torch.randn_like(z) * 0.08
                else:
                    # Swap both sides together for the entire window and negate lateral channel 0.
                    flipped = z.flip(-1)
                    flipped[:, 0] = -flipped[:, 0]
                    z = torch.where(torch.rand(len(z), 1, 1, 1, 1) < 0.5, flipped, z)
                optimizer.zero_grad()
                error = loss(
                    model(z).flatten(),
                    torch.tensor(y[0][idx.numpy()], dtype=torch.float),
                )
                error.backward()
                optimizer.step()
        p = predict(1)
        cutoff = initial if epoch == 0 and initial is not None else threshold(y[1], p)
        scores = metrics(y[1], p, cutoff)
        history.append(dict(epoch=epoch, threshold=cutoff, validation=scores))
        print(name, epoch, round(scores["f1"], 4), flush=True)
        if best is None or scores["f1"] > history[best]["validation"]["f1"]:
            best, state = epoch, copy.deepcopy(model.state_dict())
        elif epoch - best >= 6:
            break
    model.load_state_dict(state)
    cutoff = history[best]["threshold"]
    torch.save(dict(weights=state, threshold=cutoff), LAB / (name + "-candidate.pt"))
    return dict(
        history=history,
        selected_epoch=best,
        test=evaluate(2, cutoff),
        external=evaluate(3, cutoff) if len(x) > 3 else None,
    )


def angles():
    raw, labels = load()
    blocks = split(labels)
    blocks[2] = [np.sort(np.concatenate(blocks[2]))]
    artifact = json.loads((ROOT / "web/src/components/pose/exercise.json").read_text())
    layers = []
    for w, b in zip(artifact["weights"], artifact["bias"]):
        layer = nn.Linear(len(w), len(b))
        with torch.no_grad():
            layer.weight.copy_(torch.tensor(w).T)
            layer.bias.copy_(torch.tensor(b))
        layers.extend([layer, nn.ReLU()])
    x = [
        torch.tensor(
            (np.vstack([features(raw[i]) for i in group]) - artifact["mean"])
            / artifact["scale"],
            dtype=torch.float,
        )
        for group in blocks
    ]
    y = [(labels[np.concatenate(group)] == "Squats").astype(int) for group in blocks]
    return fit(
        "angles", nn.Sequential(*layers[:-1]), x, y, 16, 0.00015, artifact["threshold"]
    )


def optical(center=False):
    data = prepare()
    records = json.loads(str(data["records"]))
    windows = data["windows"]
    meta = [records[i] for i in windows[:, 0]]
    groups = ["train", "validation", "test", "external"]
    masks = [np.array([r["split"] == g for r in meta]) for g in groups]
    assert np.all(sum(masks) == 1)
    subjects = [{r["subject"] for r in meta if r["split"] == g} for g in groups]
    assert sum(map(len, subjects)) == len(set.union(*subjects))
    targets = np.array([int(r["activity"] == "squat") for r in meta])
    # xyz channels over time x anatomical level x side, causal 64-frame context.
    x = []
    for mask in masks:
        z = sequence(data["features"], windows[mask], 64, slice(0, 30))[:, 3::4]
        if center:
            # Suppress static marker offsets and focus on within-window changes.
            z = (z - z.mean(axis=1, keepdims=True)) * 10
        x.append(
            torch.tensor(z.reshape(-1, 16, 5, 2, 3), dtype=torch.float)
            .permute(0, 4, 1, 2, 3)
            .contiguous()
        )
    model = nn.Sequential(
        nn.Conv3d(3, 16, (3, 3, 2), padding=(1, 1, 0)),
        nn.BatchNorm3d(16),
        nn.SiLU(),
        nn.Conv3d(16, 24, (3, 3, 1), padding=(1, 1, 0), stride=(2, 1, 1)),
        nn.BatchNorm3d(24),
        nn.SiLU(),
        nn.AdaptiveAvgPool3d((2, 5, 1)),
        nn.Flatten(),
        nn.Dropout(0.2),
        nn.Linear(240, 1),
    )
    return fit(
        "centered" if center else "optical",
        model,
        x,
        [targets[m] for m in masks],
        24,
        0.003,
    )


def centered():
    return optical(center=True)


if __name__ == "__main__":
    torch.set_num_threads(3)
    results = {}
    for experiment in (angles, optical, centered):
        torch.manual_seed(17)
        results[experiment.__name__] = experiment()
        write(LAB / "retune.json", results)
