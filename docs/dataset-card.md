# Data and rights

The loader checks SHA-256 before parsing both local files. [Manifest](manifest.json) lists counts and transformations. No raw recordings or CSVs are shipped.

* [Kaggle exercise detection](https://www.kaggle.com/datasets/mrigaankjaswal/exercise-detection-dataset) was listed as CC0. All 31,033 rows are left-side shoulder, elbow, hip, knee and ankle angles. Ground angle columns are unused. Zero exact five-angle duplicates, no nonfinite or out-of-range values. Activity labels do not establish movement phase, quality or complete repetitions. No visibility labels, timestamps, subject IDs, demographics, recording boundaries or camera metadata are available. Label accuracy cannot be independently verified.
* [Hugging Face four exercises](https://huggingface.co/datasets/shanover/exercise-mediapipe-4exercise/tree/04180a84b8ef7cbb62fe66167c805dfd91c09437) has no explicit license in the available metadata. Retain locally for the existing negative stress test only. Resolve rights before further reuse. No fitting or redistribution. Left-side cosines are converted with arccos to degrees. Missing ankle features take training means. Definitions and cadence may differ. All 30,612 rows are negatives, including 9,454 reverse lunges. External sensitivity is unknown.

## Split protocol

Each activity occupies one source run. Reserve the final 20% per activity for comparison with v1. Leave 75–80% unused. Split the first 75% into two contiguous blocks. In each, take the first 80% less 96 rows for fitting and the last 20% less 96 rows for validation, with gaps on both sides of validation. The total is 17,653 training, 3,700 validation, 3,472 unused and 6,208 test. Reset histories per development block. Replay all test rows in source order without label resets. Concatenating held-out excerpts introduces artificial transitions. The same issue affects external playback.

These gaps prevent direct window overlap. They cannot establish subject or recording independence. Do not compute participant confidence intervals from these rows. Obtain consented, timestamped sequences with subject and recording IDs, including seated transitions, bends, kneeling, walking, partial squats, deadlifts, stairs, twists, different views and occlusion. Split by person and site before extracting windows.

[UI-PRMD](https://www.idahofallshighered.org/vakanski/ui-prmd.html) offers ten participants under PDDL using Kinect and Vicon. Validate a sensor-to-angle mapping first. [FineGym](https://sdolivia.github.io/FineGym/) focuses on gymnastics. Fitness-AQA, KIMORE and NTU RGB+D have no verified compatible import in this release. No additional sources were pooled.

## Subsequent optical study

The [optical audit](dataset-audit.md) covers a separate study using UI-PRMD Vicon data and independent Zenodo markers. The original sources above were not pooled with it.
