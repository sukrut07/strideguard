# Optical motion capture audit

The [source register](dataset-sources.md) documents rights and exclusions. The lab uses only optical marker positions. UI-PRMD Vicon positions use 100 Hz millimetres with Z vertical. The external TRC files declare 120 Hz metres with Y vertical. Both are mapped to shoulder, anterior pelvis, knee, ankle and toe pairs. No Kinect, video or MediaPipe coordinates were pooled. Incorrect-form squat recordings still have a squat activity label. The negative pool includes chair transitions and lunges. There are no verified per-frame phase, visibility or rep labels in the selected continuous files.

| Partition | Subject IDs | Files | Raw after timestamp deduplication | Accepted native frames | 25 Hz samples | Windows | Positive windows |
|---|---|---:|---:|---:|---:|---:|---:|
| Train | UI 1–6 | 118 | 316,181 | 313,521 | 78,368 | 12,821 | 1,462 |
| Validation | UI 7–8 | 40 | 96,181 | 96,138 | 24,029 | 3,920 | 468 |
| Internal test | UI 9–10 | 40 | 97,015 | 92,870 | 23,213 | 3,789 | 433 |
| External test | Zenodo 1–21 | 99 | 1,199,972 | 1,199,700 | 249,947 | 41,424 | 9,565 |
| Total | 31 | 297 | 1,709,349 | 1,702,229 | 375,557 | 61,954 | 11,928 |

Original v1 trained on 23,273 rows and v2 on 17,653, both from a 31,033-row angle table with no known subject count. The new corpus is separate. Counts refer to source-specific IDs and distinct files. There is no cross-study identity registry. Participants share lab conditions. Overlapping windows are highly correlated. The number of independent squat repetitions is unknown.

## Quality decisions

- 1,709,350 observed timestamps before removing one repeated timestamp with identical coordinates from participant 19 HighKnees. Participant 16 Walk_2km had 14,454 observations against 14,461 declared. No missing rows were synthesized. Observed intervals were checked against the rate.
- Both Vicon variants lack participant 3 inline lunge, as documented by the authors. Expected archive membership explicitly excludes that pair. No duplicate recording fingerprints passed ingestion.
- Rejected 6,860 rows with missing, nonfinite or zero markers and 260 with thigh or shank lengths outside 0.08–1.2 m. The quality score is the accepted fraction. This screen does not prove pose accuracy.
- Retained 7,296 adjacent exact positional repeats and 200,953 near repeats below 1 mm at distinct times. These can be stationary poses. Flagged 188 jumps over 20 cm between successive rows. Counts include transitions involving invalid coordinates. No automatic action relabeling.
- Sample the nearest native frame on a 25 Hz grid. Split at invalid data. Emit a prediction every six samples after the first 16, padding longer histories with the first valid sample in that run. No padding contributes to corpus counts. Derivatives approximate the grid interval. Rapid movements may alias.
- Activity labels apply to the whole file, including pauses. Training-only mining identified 973 negative windows at a fixed 0.5 logistic threshold. Of these, 693 were chair movements, 181 side lunges, 38 inline lunges, 39 scaption, 18 hurdle steps, three extensions and one rotation. They received double weight in subsequent fits. These are source-labelled windows, not manually reannotated errors. There was one mining pass.

The ignored run directory contains the per-record audit, source fingerprints and hard-negative indices. Each window records a recording index, run start, endpoint and native frame index. Approximate elapsed time is native index divided by source Hz. The cache retains features rather than duplicating raw video. Audit statistics, temporal samples and endpoint coverage are distinct denominators.
