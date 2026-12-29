# Squat recognition tuning study

Run `.venv/bin/python -m backend.ml.retune` after the [angle](exercise-model.md) and [optical](research-report.md) dataset setup. Local checkpoints and full validation curves are in `data/lab/*-candidate.pt` and `data/lab/retune.json`. No automatic promotion.

The outcome is whether the window belongs to a squat recording. It does not measure landmark error, repetition quality or clinical outcomes. Windows overlap. The angle data uses blocked runs with unknown subject overlap. Optical subjects are disjoint across partitions.

| Model | Split | Accuracy | Precision | Recall | F1 | FP | FN |
|---|---|---:|---:|---:|---:|---:|---:|
| angles | test | 90.75% | 72.85% | 67.90% | 70.29% | 253 | 321 |
| optical | test | 100.00% | 100.00% | 100.00% | 100.00% | 0 | 0 |
| optical | external | 76.47% | 38.72% | 3.23% | 5.96% | 489 | 9256 |
| centered | test | 97.78% | 86.43% | 95.61% | 90.79% | 65 | 19 |
| centered | external | 93.47% | 78.32% | 99.19% | 87.53% | 2626 | 77 |
| Existing optical trees | test | 95.80% | 73.30% | 99.54% | 84.43% | 157 | 2 |
| Existing optical trees | external | 94.16% | 97.74% | 76.46% | 85.80% | 169 | 2252 |

The browser MLP retained epoch 0 after six fine-tuning epochs failed to improve validation F1. The new optical Conv3D models use xyz channels over 16 time steps, five body levels and two sides. Validation F1 selected epochs 17 and 5 respectively. The centered variant subtracts each window’s mean pose. It was designed after inspecting external errors and is exploratory. Its higher recall comes with more false positives. The tree comparison uses the saved study.

Neither pipeline cleared 97% accuracy across datasets. Keep current models. Evaluate on new participants with independently labeled camera recordings before promotion. Joint-location accuracy needs synchronized reference landmarks and a predefined distance tolerance.
