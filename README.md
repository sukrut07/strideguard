# StrideGuard

Supervised Timed Up and Go video review for clinicians. Research software. Keep a trained person beside the participant throughout. Stop if unsafe. Use independent stopwatch timing and professional judgement. No automated measurement has been clinically validated.

## Architecture and delivery plan

1. Define owner isolation and retention boundaries in [SQL](supabase/migrations/001_core.sql). One Supabase Auth account owns each patient and associated assessments. Use pseudonymous identifiers.
2. Build the Python measurement engine. Decode video presentation timestamps with PyAV, inspect image quality with OpenCV, estimate 33 points with Pose Landmarker Full and reject incomplete phase sequences. Keep experimental ML separate from screening.
3. Connect FastAPI to Supabase Auth, PostgreSQL and a private video bucket. Queue work outside the HTTP request. Test with a disposable local workspace.
4. Ship the Next.js public library and authenticated clinician workspace with capture, evidence review, PDF printing and longitudinal review.
5. Verify builds, inference and workflow. Before clinical use, validate timing against independent raters across cameras, mobility aids, lighting and populations. Measure rejection rates and subgroup errors as well as agreement.

See the [CDC protocol](https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-tug-508.pdf). The older-adult screening threshold requires a valid supervised test. A shorter time cannot rule out a fall.
