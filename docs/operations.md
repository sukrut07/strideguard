# Service boundaries and operations

## Identity and records

The local demo opens directly in the doctor dashboard and stores test data separately under data/open-demo. Keep the demo bound to loopback. Never proxy it publicly.

In hosted mode the browser obtains a Supabase Auth session and sends its bearer token to FastAPI. The API resolves the user with Supabase Auth. A service-role connection performs explicit owner-filtered reads and writes. The service role bypasses RLS, so review every new endpoint for ownership checks. Authenticated database clients have owner-only SELECT policies. Composite foreign keys prevent cross-owner patient links. No shared clinic roles, patient portal or credential verification are implemented. A registered account is not proof of professional status.

A patient has a code and history. Each assessment stores consent timestamp, setup confirmations, camera markers, cue, result, review state and notes. Video is stored under an owner and assessment UUID in the private recordings bucket. The browser fetches bytes through the authenticated API and revokes its temporary object URL on cleanup. The public workspace route renders only the login shell before session resolution. API responses set no-store and noindex. Metadata and robots exclusions are supplemental controls.

Save notes before using Print / Save PDF. Choose Save as PDF in the browser dialog and check the destination. A downloaded file leaves application control. The PDF uses the latest saved notes and review state. The app does not upload PDFs to a third party.

## API and recovery

| Request | Outcome |
|---|---|
| GET or POST /patients | Directory or new patient |
| POST /patients/{id}/visits | Multipart file and JSON setup field, returns 202 |
| GET /visits | Owner history with summary metrics |
| GET /visits/{id} | Status, evidence and eligible screening |
| GET /visits/{id}/video | Original clip after owner check |
| PATCH /visits/{id} | Save notes and review confirmation |
| DELETE /patients/{id} | Remove clips, visits and patient after processing |

Use one API process for initial evaluation. FastAPI schedules background work in-process with a single inference lock. A restart can strand queued or processing records. Stop intake, verify the worker has stopped and inspect affected rows and corresponding objects by UUID. An authorised administrator can mark abandoned jobs failed and request a new submission. Do not manually set complete or fabricate evidence. Verify partial deletions against bucket contents and the database. Remove patient records through the API before retiring an Auth account to avoid orphaned objects.

## Release gates

- Configure TLS, restricted account provisioning, MFA, network limits, backups, incident response and monitoring without patient payloads. Run cross-account and session-expiry tests on a dedicated hosted project. Test storage size limits and failure recovery.
- Install a reverse-proxy body limit before multipart parsing. Requests currently buffer up to 100 MiB of video, and full landmark traces live in JSONB. Benchmark concurrency, database response sizes and timeouts. Isolate untrusted media decoding with strict process limits. Replace the local lock with a durable queue, leasing, retry limits and idempotent cleanup for multi-worker deployments.
- Define deletion schedules for primary data, backups, exported reports and logs. Add immutable access and review history, retention enforcement and withdrawal procedures. Obtain applicable privacy, security and clinical governance approvals before handling identifiable patient information.
- Verify supported browsers, real phones, camera and microphone denial, spoken cue audibility, replay seeking and dark/light accessibility with keyboard and assistive technologies. Measure Core Web Vitals in the deployment environment. Dynamic imports defer capture and chart dependencies until needed.
