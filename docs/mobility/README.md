# Mobility workflow

Use fictional data only. In the workspace choose **Register patient** or select an existing code under **Patients**. The overview also offers six isolated examples. Live Detection remains a separate ephemeral workflow. No patient data is sent from the examples or automatically carried from live detection into records.

## Installation and release

With the existing dependencies there are no new packages. For a fresh development environment run these commands from the repository root.

```sh
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements-dev.txt
(cd web && npm ci && npx playwright install chromium)
```

Apply [004_mobility.sql](../../supabase/migrations/004_mobility.sql) once in the target Supabase SQL Editor after migrations 001–003, before releasing both services together. Verify in staging with two approved accounts. Each must only read, edit and delete its own records. Confirm a direct change to an existing assessment setup is rejected and a notes update still succeeds. Existing profiles can be null. The migration retains grants and owner policies.

## Authenticated API

| Method and path | Behavior |
| --- | --- |
| GET /mobility/examples | Generates six fictional cases in memory |
| GET /patients/{patient} | Returns one owned patient |
| PATCH /patients/{patient} | Replaces supplied profile and history, preserving previous snapshots |
| POST /patients/{patient}/observations | Records clinician-entered observations or deferral without video |
| GET /visits/{id}/compare/{prior} | Compares signed visits for one patient in chronological order |

Patient creation accepts an optional profile. Video upload now requires setup.context and both recording permissions. The assessment setup freezes the version, patient profile and conditions. Job input excludes intake details. Review updates notes and sign-off only. The previous comparison is recomputed against available reviewed records so a withdrawn record disappears. Correct an erroneous immutable measurement by withdrawing or deleting the visit under the existing policy and recording a new observation.

## Interpretation boundaries

* [TUG worksheet](https://www.cdc.gov/steadi/media/pdfs/STEADI-Assessment-TUG-508.pdf). The existing Seated event stores the operator cue. Seated again is a pose estimate. Only the independently verified time from Go to sitting, with standard 3 m protocol and signed review, triggers comparison. The implementation uses age 65+ as its older-adult gate. Record age on each visit because age in completed years does not determine a birthday.
* [Chair stand worksheet](https://www.cdc.gov/steadi/media/pdfs/STEADI-Assessment-30Sec-508.pdf). Version STEADI-2017-v1 in backend/mobility.py uses seven five-year bands from 60 through 94. The clinician selects the reference category independently of gender. Needing arms terminates the standard test with zero. Only a final rise beyond halfway adds one. Modified trials retain raw entries.
* Numeric changes do not establish recovery. Verify that tasks, equipment, assistance, joint definitions and conditions match before comparing. Self-reported limitations never determine suitability. BMI display is limited to adults aged 20+ and does not affect scoring.
* In capture.tsx the configurable detector options flag gaps over 500 ms, landmark jumps over 0.18 normalized image units per sampled frame and shoulder spans over 0.14 image widths. These are unvalidated technical heuristics. Real motion can resemble jitter and shoulder span cannot establish camera orientation. Review recordings manually. The live checks are transient. Saved visibility is clinician-entered and video analysis retains its existing quality checks.
* Before research use, compare against labeled recordings and independent observers across devices, angles, lighting, age bands, aids, prostheses and occlusion patterns. Quantify false warnings, dropout, timing and count error, agreement between raters and repeatability. Review reference applicability separately. No clinical validation or diagnostic claims.

## Reproduce the browser check

Start the web development server on localhost port 3000 with the usual Supabase public configuration. The test intercepts authentication and API traffic. Run an isolated local API in another terminal.

```sh
STRIDEGUARD_LOCAL_DIR=$(mktemp -d) STRIDEGUARD_ENV=development STRIDEGUARD_DEMO_MODE=true SUPABASE_URL='' SUPABASE_SERVICE_ROLE_KEY='' .venv/bin/python -m uvicorn backend.main:app --port 8108
```

Run `cd web && node tests/mobility.cjs`. See [desktop intake](intake.png), [mobile report](report.png) and [print output](report.pdf). The print option hides the patient code, profile, condition fields and notes by default. Exported observations can still contain sensitive information.

## Comparison and review policy

Enter pain and fatigue as whole numbers from 0 to 10 or explicitly select Unknown or Declined. Confirm physical assistance separately from equipment. A change in aid, assistance or protocol blocks the numerical comparison. A different camera setup or reported limitation blocks estimates from video and projected angle comparisons. Independently verified timing can remain comparable. The automatic report looks for the latest compatible reviewed visit. Use the profile selectors to inspect other pairs. Check free-text descriptions for equivalent conditions before interpreting changes.

Video estimates are listed separately from clinician entries. The browser checks the setup before recording. The backend does not infer whether the supervisor's declarations are accurate. The recorded TUG pipeline still rejects an unusable recording as a whole. In that case use the separate manual observation workflow for independently verified timings. A deferred entry stores the decision without performance values. Rejection by the recording pipeline is separate from clinician sign-off.

For a production build on an alternate local port, set WEB_ORIGIN on the isolated API and TEST_WEB_ORIGIN on the mobility browser test to the same web origin. Use a fresh temporary local directory. The test writes fictional screenshots and an A4 PDF under /tmp.
