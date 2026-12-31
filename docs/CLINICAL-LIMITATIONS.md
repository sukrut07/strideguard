# Clinical Limitations & Intended Use

## Purpose and Scope

This document defines what StrideGuard can and cannot measure, sets clear clinical safety boundaries for operators, and prevents misinterpretation of 2D pose tracking, heuristic timing, or experimental ML research outputs.

## Intended Users

- Mobility and rehabilitation researchers evaluating camera-assisted movement review workflows.
- Supervising clinicians conducting structured Timed Up and Go (TUG) or timed chair/extremity trials using an **independent manual stopwatch and protocol verification**.

## Explicit Non-Capabilities & Prohibitions

StrideGuard **does not**:

1. **Diagnose medical conditions** — it cannot diagnose Parkinson's disease, stroke, multiple sclerosis, osteoarthritis, neuropathy, or frailty.
2. **Predict disease progression** — longitudinal visit charts are descriptive summaries under matching setup conditions only.
3. **Determine fall risk independently** — the STEADI `>= 12 s` review notice is displayed **only** when a TUG assessment reaches `complete`, the older-adult protocol flag is set, and a verified clinician explicitly confirms review (`reviewed = true`). A short TUG duration never rules out fall risk.
4. **Recommend or adjust treatment** — pose angles and heuristic counts cannot substitute for neurological examination, force-plate kinetics, or clinical judgment.
5. **Produce validated 3D metrology** — MediaPipe returns monocular image-plane (`x`, `y`) landmarks plus relative depth (`z`); projected 2D knee and trunk angles depend on perpendicular camera alignment and lens perspective.
6. **Replace live human supervision** — a trained supervisor must stay beside the participant throughout every timed attempt. If assisting safely causes a two-person camera rejection, accept rejection and rely on manual stopwatch timing.

## Technical Constraints Affecting Measurements

| Domain | Mechanism | Limitation |
|---|---|---|
| Camera live detection (`/workspace#Live-Detection`) | Browser MediaPipe Pose Landmarker Full | Heuristic joint-angle thresholds (`<= 120°`, `>= 155°`), 2D hip progress, averaged knees (masks asymmetry), sensitive to occlusion, lighting, and >400–600 ms tracking gaps. |
| CDC 30-second chair stand | Manual verification gate | Automatic count never triggers age/sex normative reference comparisons (`60–94` bands); only an independently verified manual stopwatch count activates reference comparison. |
| Recorded TUG pipeline (`backend/biomechanics/tug.py`) | PyAV decoding + MediaPipe Full + threshold phases | Seat contact is visually inferred from knee angle (`<= 145°`, `<= 130°`) and position rather than chair pressure sensors; spoken Go cue relies on browser audio synthesis and must be cross-checked against recorded audio. |
| Experimental ML models (`backend/ml/`, `docs/mocap/`) | v2 96-frame webcam MLP & optical Extra Trees / 3D CNN | Multiple benchmark targets remain unmet across datasets (`OPTIMIZATION-REPORT.md`, `research-report.md`, `retune.md`). Outputs remain research-only and never populate patient records. |
| Local AI assistant (`backend/coach.py`) | Bounded rule filter + optional local Ollama (`qwen2.5:0.5b`) | Answers only from current browser measurements or static guidance. Refuses diagnosis/prognosis queries, strips prompt-injection attempts, and is disabled in hosted deployments. |

## Related Documentation

- [Measurement rules & TUG protocol](measurements.md)
- [Clinician workbench guide](workbench.md)
- [Squat MLP model card](model-card.md)
- [Optical research report](research-report.md)
