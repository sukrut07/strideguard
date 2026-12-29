import json
import subprocess

import numpy as np
import torch
from sklearn import metrics as m

from .acquire import ROOT
from .lab import metrics, sequence, summarize, write


def export(out, model, x, p):
    file = out / "classifier.onnx"
    neural = isinstance(model, torch.nn.Module)
    if neural:
        torch.onnx.export(
            torch.nn.Sequential(model, torch.nn.Sigmoid()).eval(),
            torch.from_numpy(x[:1]),
            str(file),
            input_names=["input"],
            output_names=["probability"],
            opset_version=17,
            dynamo=False,
        )
    else:
        x = x[:, 0] if x.shape[1] == 1 else summarize(x)
        if hasattr(model, "suffix") and model.suffix == ".ubj":
            from xgboost import XGBClassifier

            saved = model
            model = XGBClassifier()
            model.load_model(saved)
            from onnxmltools import convert_xgboost
            from onnxmltools.convert.common.data_types import FloatTensorType

            onnx = convert_xgboost(
                model,
                initial_types=[("input", FloatTensorType([None, x.shape[1]]))],
                target_opset=15,
            )
        else:
            from skl2onnx import to_onnx

            onnx = to_onnx(
                model, x[:1], options={id(model): {"zipmap": False}}, target_opset=17
            )
        file.write_bytes(onnx.SerializeToString())
    write(
        out / "probes.json", dict(x=x.tolist(), p=p.tolist(), shape=[1, *x.shape[1:]])
    )
    print("Exported", file, file.stat().st_size, "bytes")
    subprocess.run(["node", "tests/mocap.mjs", str(out)], cwd=ROOT / "web", check=True)
    return json.loads((out / "browser.json").read_text())


def evaluate(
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
    cols,
    t,
    audit,
    profile,
):
    report = dict(
        profile=profile,
        baseline={},
        fingerprint=json.loads((out / "audit.json").read_text())["fingerprint"],
        trial=leader + 1,
        split=audit,
        selected={k: v for k, v in results[leader].items() if k != "history"},
    )
    write(
        out / "normalization.json",
        dict(
            mean=mu.tolist(),
            std=sd.tolist(),
            window=n,
            threshold=t,
            features=results[leader]["features"],
        ),
    )
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig, axes = plt.subplots(3, 3, figsize=(15, 11), layout="constrained")
    ax = axes.ravel()
    for name, group in parts.items():
        z = (sequence(features, w[group], n, cols) - mu) / sd
        p = predict(z).astype(float)
        labels = y[group]
        frame_predict, frame_mu, frame_sd, frame_cols, frame_t = baseline
        frame_x = sequence(features, w[group], 1, frame_cols)
        report["baseline"][name] = metrics(
            labels, frame_predict((frame_x - frame_mu) / frame_sd), frame_t
        )
        r = metrics(labels, p, t)
        print(
            name,
            r["confusion"],
            "P {:.4f} R {:.4f} F1 {:.4f} BA {:.4f} AUC {:.4f}".format(
                r["precision"],
                r["recall"],
                r["f1"],
                r["balanced_accuracy"],
                r["roc_auc"],
            ),
        )
        r["subjects"] = {}
        for subject in np.unique(subjects[group]):
            mask = subjects[group] == subject
            r["subjects"][subject] = m.confusion_matrix(
                labels[mask], p[mask] >= t, labels=[0, 1]
            ).tolist()
        mats = np.array(list(r["subjects"].values()))
        rng = np.random.default_rng(17)
        draws = mats[rng.integers(0, len(mats), (2000, len(mats)))].sum(1)
        tn, fp, fn, tp = draws.reshape(-1, 4).T
        r["subject_bootstrap_f1"] = np.quantile(
            2 * tp / np.maximum(1, 2 * tp + fp + fn), [0.025, 0.975]
        ).tolist()
        r["activities"] = {
            a: dict(
                count=int(sum(actions[group] == a)),
                matches=int(sum(p[actions[group] == a] >= t)),
            )
            for a in np.unique(actions[group])
        }
        report[name] = r
        if name == "validation":
            idx = np.linspace(0, len(p) - 1, 96, dtype=int)
            probes = (z[idx], p[idx])
        if name in ["test", "external"]:
            i = int(name == "external")
            m.ConfusionMatrixDisplay(
                np.array(r["confusion"]), display_labels=["other", "squat"]
            ).plot(ax=ax[i], colorbar=False, cmap="Blues")
            ax[i].set_title(name)
            x1, x2, _ = m.roc_curve(labels, p)
            ax[2].plot(x1, x2, label=name)
            x1, x2, _ = m.precision_recall_curve(labels, p)
            ax[3].plot(x2, x1, label=name)
    for trial in results:
        h = trial["history"]
        if h:
            tag = trial["kind"] + (" aug" if trial["augmentation"] else "")
            for j, keys in enumerate(
                [
                    ["train_loss", "val_loss"],
                    ["train_acc", "accuracy"],
                    ["precision", "recall", "f1"],
                ]
            ):
                for key in keys:
                    ax[4 + j].plot([r[key] for r in h], label=tag + " " + key)
    ax[7].bar(np.arange(len(results)) + 1, [r["validation"]["f1"] for r in results])
    ax[8].bar(list(audit), [r["windows"] for r in audit.values()])
    for j, title in enumerate(
        [
            "ROC",
            "Precision versus recall",
            "Loss",
            "Accuracy",
            "Validation",
            "Trial F1",
            "Windows",
        ],
        2,
    ):
        ax[j].set_title(title)
        if j < 7:
            ax[j].legend(fontsize=6)
    fig.savefig(out / "results.png", dpi=130)
    plt.close(fig)
    if hasattr(model, "feature_importances_"):
        importance = model.feature_importances_
        report["importance"] = importance.tolist()
        top = np.argsort(importance)[-15:]
        fig, axis = plt.subplots(figsize=(8, 5), layout="constrained")
        names = ["last", "mean", "std", "range", "change"]
        axis.barh(
            [f"{names[i // len(mu)]} feature {i % len(mu)}" for i in top],
            importance[top],
        )
        axis.set_title("Training impurity importance • top 15")
        fig.savefig(out / "importance.png")
        plt.close(fig)
    write(out / "evaluation.json", report)
    report["browser"] = export(out, model, *probes)
    report["model_bytes"] = (out / "classifier.onnx").stat().st_size
    targets = dict(
        precision=0.95,
        recall=0.9,
        f1=0.92,
        specificity=0.98,
        accuracy=0.95,
        balanced_accuracy=0.94,
        roc_auc=0.97,
    )
    failed = [
        f"{split}.{k}"
        for split in ["test", "external"]
        for k, v in targets.items()
        if report[split][k] < v
    ]
    if report["external"]["fpr"] >= 0.01:
        failed.append("external.fpr")
    if report["browser"]["p95_us"] >= 100:
        failed.append("latency")
    report["failed"] = failed
    write(out / "evaluation.json", report)
    print("04 / FINAL EVALUATION   •   single frame → selected temporal model")
    for name in ["validation", "test", "external"]:
        print(
            f"{name:12} F1 {report['baseline'][name]['f1']:.3f} → {report[name]['f1']:.3f}   {report[name]['confusion']}"
        )
    print("RESEARCH ONLY | Failed targets", failed)
    print("Results", out)
