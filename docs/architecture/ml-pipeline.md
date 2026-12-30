# Diagram 11 — Machine Learning Research Pipeline

**Scope:** Offline model training, participant-disjoint validation, ONNX export, parity testing, and strict isolation from clinical workflows (`backend/ml/`, `scripts/`, `docs/mocap/`, `web/src/components/pose/`).

```mermaid
flowchart LR
  Acquire["Dataset Acquisition & Checksum Verification (acquire.py / train-exercise.sh)"] --> Audit["Quality Filter & Participant-Disjoint Partitioning (mocap.py / exercise.py)"]
  Audit --> Split["Train / Validation / Frozen Test / External Splits"]
  Split --> Train["Train Standardizers & Candidates (lab.py / exercise.py / retune.py)"]
  Train --> Threshold["Select Threshold Strictly on Validation F1"]
  Threshold --> FrozenEval["Evaluate Once on Held-Out Test & External Datasets"]
  FrozenEval --> Export["Export Artifacts (exercise.json / classifier.onnx / normalization.json)"]
  Export --> Parity["Browser Parity Verification (network.mjs / optical.mjs / mocap.mjs)"]
  Parity --> Gate{"Release Criteria Pass?"}
  Gate -->|"Currently Fail (6/8 Angle, 7/9 Optical)"| Isolated["Isolated Research-Only Status (Never Used in Clinical TUG Scoring)"]
```
