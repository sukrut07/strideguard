# Experimental pose classifier

In Live Detection, enable the camera and open Movement → Research preview outside a timed trial. This is an engineering experiment. An output describes similarity to exercise frames. It says nothing about form, ability, safety, disease or future falls. The classifier is isolated from TUG, the repetition counter, the assistant and PDF reporting.

## Reproduction

Follow the README setup, then run from the repository root with network access. The script downloads two public files into ignored data/training and checks their SHA-256 digests before parsing. Inspect the upstream terms before use. Training replaces the weights and metrics tracked in Git. Rebuild the web app after changing them.

```sh
uv pip install -r backend/ml/requirements.txt
sh scripts/train-exercise.sh
node web/tests/network.mjs
npm run build --prefix web
```

- [Kaggle exercise angles](https://www.kaggle.com/datasets/mrigaankjaswal/exercise-detection-dataset) was listed as CC0. Each row represents one side. Squats are the positive class. Jumping jacks, pull ups, push ups and Russian twists are negatives.
- [Hugging Face exercise angles](https://huggingface.co/datasets/shanover/exercise-mediapipe-4exercise/tree/04180a84b8ef7cbb62fe66167c805dfd91c09437) supplied a separate local stress test. The dataset metadata gives no explicit license. No rows entered fitting or redistribution. Resolve reuse rights before further use. The four labels describe rows, curls, presses and lunges. The test converts left-side angle cosines to degrees and supplies a missing ankle sentinel. Joint definitions may differ.
- No patient recordings, synthetic squat form labels or TUG diagnoses entered training. MediaPipe and Ollama remain pretrained components.

## Training and results

The training script uses shoulder, elbow, hip, knee and ankle angles scaled by 180. It masks the ankle in 15% of training samples each epoch with a seeded generator. The hidden layers have 32 and 16 ReLU units. Adam uses a 0.003 initial learning rate, batches of 128 and a positive class weight of five. Seed 17 and 35 passes produced the [loss history and test probes](training.json).

Per class, the first 75% of source rows are used for fitting. The next 5% form a gap. The remaining rows are evaluated after exact training duplicates are removed. The 23,273 training rows and 6,208 evaluation rows have no reliable participant split. Adjacent frames may be correlated. Architecture and weighting changed after inspecting early results, so the results are exploratory.

| Actual class | Matched | Did not match |
|---|---:|---:|
| Squat | 616 | 384 |
| Other | 907 | 4,301 |

At the 0.5 decision threshold, frame recall was 61.6% and precision was 40.4%. The external check flagged 1,068 of 30,612 non-squat rows. External sensitivity cannot be calculated. These results concern individual rows. The browser requires both sides and abstains on unreliable landmarks. It displays disagreement separately. Its bilateral accuracy has not been measured.

Do not promote this model into care decisions. Obtain consented, representative recordings and independently labelled manoeuvres, separate participants before development, freeze thresholds, and measure errors and abstention on unseen sites and devices. Review failures by viewpoint, occlusion and use of assistive equipment.

## Interface sources and checks

The public landing uses the [MEDINEST](https://dribbble.com/shots/27018651-MEDINEST-Healthcare-Website-Doctor-Appointment-Platform) palette and [doctor booking](https://dribbble.com/shots/26382071-Healthcare-Web-UI-Doctor-Booking-Website-Medical-Website) visual references. The workspace draws on [Clinico](https://dribbble.com/shots/26481376-Clinico-Dashboard-UX-UI-Design-for-Patient-Doctor-Management). The [Unsplash portrait](https://images.unsplash.com/photo-1612349317150-e413f6a5b16d) is illustrative and implies no affiliation. The pointer movement is an original GSAP interpretation of [Photo Drift](https://metalforge.xyz/photodrift). No MetalForge shader was bundled. Lenis is confined to the landing page. The React Bits BlurText component uses Motion.

The refreshed build passed lint, Next production compilation, Ruff, 20 Python tests, engine checks, model parity probes and the studio, timed, live, workflow, evidence and accessibility browser suites. The earlier Lighthouse record predates this visual revision. Virtual-camera and automated accessibility checks do not establish hardware compatibility, clinical performance or regulatory readiness.
