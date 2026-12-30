# Guided movement workspaces

This build is for fictional profiles. A recorded movement does not establish a diagnosis or clearance to exercise. New workspaces use the same Supabase client as the clinical workspace. The local loopback demo opens as a fictional approved clinician. Switch workspace opens onboarding.

## Five-minute walkthrough

1. Sign in as an approved clinician. Choose **Run new assessment**. Choose a patient code or register a fictional adult. After registration, choose **Guided assessment** on the profile. The existing **New assessment** on a patient profile opens manual entry and recorded TUG instead.
2. Confirm the current age and conditions. Choose an arm, seated, lower-body or posture protocol. Select excluded actions explicitly. Free text is not a safety classifier. A clinician can document a modification and review the remaining actions. A deferred or unresolved plan does not open the camera.
3. Review the ordered checklist. Choose the current device or **Scan QR with phone**. For phone use, run on an HTTPS staging origin reachable by both devices. A localhost link on a phone points to the phone itself.
4. For an arm trial, keep both wrists visible. The camera must see the requested side move and return. A timer alone cannot complete a step. Use Retry after a break, or document a skip. No video is retained in this workflow.
5. Review results and confirm saving. Enter observations, a diagnosis only if professionally established, and an optional follow-up. Sign and save. Open **Previous assessments** to revisit the record. The patient page lists signed diagnoses. The overview lists scheduled follow-ups.
6. Switch workspaces to explore the other tools. Local demo data is shared by anyone with access to that demo instance. Keep it on loopback. Never enter real medical information.

## Role boundaries

| Workspace | Records | Actions |
| --- | --- | --- |
| [Clinical](clinical.png) | Own patients, signed history and explicitly shared personal reports | Plan, supervise, review, sign, amend, print and withdraw |
| [Personal](personal.png) | Own movement logs only | Arm and seated checks, posture snapshot, repeat a profile, print, share with a registered clinician by ID and revoke |
| [Fitness](trainer.png) | Own training logs by client code | Confirm permission, choose a goal, review exercises and repeat a profile. No patient chart access |
| [Guardian](guardian.png) | In-memory observations while this workspace remains open | Age in years and additional months, descriptive observations, print and remove. No video or automated pediatric scoring |
| [Research](research.png) | Local pseudonymous prediction files and public benchmarks | Check participant and recording split overlap and count correct and missing test labels for each supplied group |
| Phone | Temporary peer invitation only | Confirm matching code and transmit video. No record or sign-off access |

[Workspace selection](roles.png) is independent of authorization. Selecting professional access writes a request only. A trusted administrator checks professional details in workspace_roles and grants clinical access via public.clinicians or server-controlled app metadata. Use the clinicians table for direct RLS reads and the sharing inbox. Research requires an administrator-assigned researcher role in app metadata. Trainer and guardian permissions are operator attestations, not independently verified relationships. Switching workspace unmounts the current session. Provider sign-out is local to the browser.

## Architecture and privacy

~~~mermaid
flowchart LR
  Auth[Supabase Auth] --> Roles[FastAPI identity and role checks]
  Roles --> Intake[Participant context]
  Intake --> Plan[Versioned rule-based plan]
  Plan --> Studio[Live checklist]
  Phone[Approved video peer] -->|WebRTC| Studio
  Studio --> Pose[MediaPipe and cycle counters]
  Pose --> Review[Operator review]
  Review -->|Confirmed observations| API[FastAPI]
  API -->|Approved clinician| Visits[Patient assessments]
  API -->|Personal or trainer| Logs[Movement logs]
  Logs -->|Recipient grant| Inbox[Clinical inbox]
  Guardian[Guardian] --> Local[In-memory observations]
~~~

The clinical profile snapshot and plan are frozen in assessment setup. Manual results remain distinct from confirmed camera cycles. Corrections retain prior signed text in revisions. Existing STEADI gates are confined to the manual clinical protocols. The guided camera checklist has no normative scoring. Posture uses the projected mid-hip to mid-shoulder angle relative to image vertical. Automatic comparisons require matching goal, code, camera choice, conditions, restrictions and protocol. Client codes are entered manually. Check identity and camera placement before interpreting differences.

Guided version 1 uses the existing full-cycle gates and sample quality criteria. Single-arm trials require the other arm lowered. Only complete cycles advance. The 1.2 second delay displays completion. Posture requires operator capture with visible joints and sufficient samples. The session records accepted attempt statistics, not raw landmarks or video. Client measurements are untrusted observations. Server checks shape, ownership, plan and quality fields but cannot establish what occurred on camera.

Personal reports include notes and context when shared. Revocation stops future reads. Downloaded exports cannot be recalled. Closing the guardian workspace clears its local history. Disable printing private fields unless explicitly needed. Never use these workspaces for real patient data before governance, device and clinical validation.

## API additions

| Endpoint | Contract |
| --- | --- |
| GET /identity | Verified access flags and requested workspaces |
| POST /identity | Role and optional request details. No professional grant |
| DELETE /identity | Explicit confirmation header required. Blocked with remaining patients and in local demo |
| POST /guided/plan | Current intake and restrictions. Returns guided-1, explanation, state and ordered steps |
| POST /guided | Intake, camera, confirmed flag and ordered attempts. First attempt UUID is the retry key |
| GET /guided/{role} | Owner and role filtered history |
| DELETE /guided/{role}/{id} | Remove an owned nonclinical session and dependent grants |
| POST /guided/share/{id}/{recipient} | Share a personal report with a clinician ID |
| DELETE /guided/share/{id}/all | Revoke all grants on an owned report |
| GET /inbox | Registered clinician sharing ID and granted reports |
| POST /camera/start | Authenticated invitation creation |
| POST /camera/host | Owner status, approval with offer or termination |
| POST /camera/guest | One-use claim followed by guest-secret status, answer or termination |

Clinical PATCH /visits/{id} additionally accepts diagnosis and follow_up. Treat 401 as expired identity, 403 as missing permission, 404 as unavailable, 409 as conflicting state, 410 as expired pairing, 422 as invalid input and 429 as too many open invitations. See backend/guided.py and backend/pairing.py for exact fields.

## Deployment and external setup

- Apply migrations 001 through 005 in order in a disposable staging database first. Do not apply to production as a side effect of tests. Migration 005 adds API-only role requests, session logs, camera links and grants. Direct patient and assessment reads now require a matching clinician row in addition to ownership. Confirm the table is populated for existing clinicians. The backend service role must remain server-only.
- Set the variables from .env.example. Supply public Supabase URL and anonymous key at web build time. Use the same project for FastAPI. Disable demo flags in hosted environments.
- In Google Cloud create a web OAuth client. Register the exact callback shown by Supabase, normally https://PROJECT.supabase.co/auth/v1/callback. Enter its ID and secret only in Supabase Google provider settings. Set the canonical site URL and allow the exact /login and /reset destinations for production and intended development origins. Test cancellation, verification email, recovery and a complete Google login on staging. Do not commit a secret.
- Configure STUN_URL and, when relay is needed, TURN_URL and TURN_SHARED_SECRET on the API. Use a TURN service supporting time-limited REST credentials. Leave these blank for same-machine tests. Signaling uses private API polling so it does not require persistent WebSocket processes on Vercel. The server handles offers and answers, never frame uploads. ICE information can include network addresses. Do not log payloads.
- Invitations expire after 120 seconds and accept a single phone claim. Compare the six-digit code on both screens. Approve on the laptop, then allow the phone camera. Disconnect either device to stop. Approved sessions have a 30-minute expiry. Expired rows are purged on subsequent starts. Schedule a database cleanup of expired camera_links independently for guaranteed retention limits. Configure edge rate limiting on guest requests. Never expose local demo mode through a tunnel.
- Validate each account type, revoked approval, consent withdrawal, cross-user isolation, account deletion, TURN relay, network interruption and mobile browsers before release. If rollback is required stop new writes and restore the prior application build. Preserve data and restrictions. Do not drop tables to roll back the UI.

## Verification

Run from the root, with Python 3.11 and Node 24. Use a fresh local demo directory and the regular Supabase-configured web build for browser interception tests.

~~~sh
python3.11 -m venv .venv
.venv/bin/pip install -r backend/requirements-dev.txt
npm ci --prefix web
npm ci --prefix supabase/tests
sh scripts/assets.sh
npm run assets --prefix web
(cd web && npx playwright install chromium)
.venv/bin/python -m pytest -q
node supabase/tests/check.mjs
(cd web && npm run lint && npm run typecheck && npm test && npm run build)
~~~

Run these in separate terminals.

~~~sh
STRIDEGUARD_LOCAL_DIR=$(mktemp -d) STRIDEGUARD_ENV=development STRIDEGUARD_DEMO_MODE=true SUPABASE_URL='' SUPABASE_SERVICE_ROLE_KEY='' .venv/bin/python -m uvicorn backend.main:app --port 8108
~~~

~~~sh
cd web
npm run dev
~~~

~~~sh
cd web
npm run test:e2e
node tests/google-login.mjs
node tests/registration.cjs
node tests/clinician-access.cjs
node tests/mobility.cjs
node tests/paired-session.mjs
node tests/guided-clinical.mjs
~~~

The last test uses data/motion.y4m as a prerecorded camera source. Pairing uses two browser contexts with synthetic video. OAuth provider responses and clinician login are intercepted. PGlite exercises migrations and privileges on synthetic data. None of these checks establish clinical accuracy.

## Implementation ledger

| Scope | Evidence or remaining dependency |
| --- | --- |
| Sign-in, role selection, clinician verification | Mocked browser checks. Real provider credentials, email delivery and hosted verification still needed |
| Guided planning, arm and seated cycles, knee bends, chair rise, posture | Engine traces and recorded knee-bend test. No validation across body types, ages or clinical conditions |
| Review, history and collaboration | Local report signing and PDF test, SQL isolation checks. Hosted sharing and revocation still need separate accounts |
| Phone pairing | WebRTC with synthetic media. Physical camera switching, scanning and relay tests still needed |
| Exercise and yoga | Searchable illustrations only outside supported tasks. No automated yoga or high-risk activity scoring |
| Guardian mode | Local observations only. No child storage, developmental screening or milestone classifier |
| Research | Local subgroup summaries. No model retraining, new datasets or clinical validation |
| Remaining extensions | Independent guardian and trainer authorization, durable nonclinical participant directories, resumable drafts, all retry attempts, multi-repetition custom plans, calendar notifications and full report version history for all roles |

## Live movement report (live-1)

In the approved clinical workspace choose **Live Detection**. Select a fictional patient or register a code. Reconfirm age, operator, goal, restrictions, support, consent and supervision before opening the camera. Professional titles are descriptive only. Ages under 18 use guardian observation outside the clinician camera. The 65-year prompt is a workflow reminder to review support needs, not an exercise prescription or risk threshold. Defer testing if suitability is unclear.

After a trial, open **Report**. Optionally add an independently measured straight walk and notes. Leave unmeasured fields blank. Time and distance must refer to the same walk. Speed divides metres by seconds. Cadence multiplies steps by 60 and divides by seconds. Average step length divides distance by steps. These descriptive values do not replace the separately administered Timed Up and Go, balance or manually verified chair protocols.

**Preview report / PDF** opens the personal copy in a separate tab. The 31 guidance and summary sections plus one page per attempt support up to nine attempts. For PDF output select A4, turn off browser headers and footers, and enable background graphics. Keep the downloaded copy private. Close the report tab when finished. Only use fictional examples in this prototype.

Stop the camera and choose **Save to assessment history** to confirm the session. Unsaved results are lost when leaving. The clinician-only POST /live-reports endpoint stores versioned participant and operator details, notes and per-task time series with the existing assessment. It stores no recordings, raw joint locations or experimental predictions. Inputs are client observations. The server checks ownership, plan, consent and bounded fields but cannot verify what happened in front of the camera. A session UUID allows retries. The original snapshot reopens in **Assessment History**. Signing and later amendments remain separate from the self-test.

For a local test use a fresh loopback demo with the recorded fixture described above. In web run node tests/live-report.mjs. The optional SAMPLE_PDF environment variable sets the destination for a fictional example. The test checks the underage and support gates, runs a knee-bend attempt, adds a fictional walk and compares the original and reopened report. See the [sample PDF](../mobility/live-self-test.pdf).
