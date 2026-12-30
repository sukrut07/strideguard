# Privacy, Consent & Data Retention

## Purpose and Scope

Explains what data stays strictly on the participant/clinician browser device, what data is transmitted and stored after explicit consent, how audit logs scrub sensitive fields, and how withdrawal and deletion operate.

## Relevant Implementation Files

- [supabase/migrations/003_security_jobs_audit.sql](../supabase/migrations/003_security_jobs_audit.sql)
- [backend/store.py](../backend/store.py)
- [backend/main.py](../backend/main.py)
- [web/src/app/live/live.tsx](../web/src/app/live/live.tsx)
- [web/src/app/workspace/capture.tsx](../web/src/app/workspace/capture.tsx)
- [web/src/app/workspace/report.tsx](../web/src/app/workspace/report.tsx)

## Trust Boundaries

See [Diagram 9 — Privacy and Trust Boundaries](architecture/privacy-boundaries.md).

1. **Public pages (`/`, `/[topic]`, `/testing`):** No cookies requiring consent, no third-party analytics trackers, and zero computer-vision or patient dependencies loaded.
2. **Live Detection (`/workspace#Live-Detection`):** Camera video frames and MediaPipe landmarks remain strictly in browser RAM (`canvas`/`<video>`). Nothing is uploaded, stored on disk, or sent to any language model (`backend/coach.py` receives only concise numerical summary context when invoked on local loopback). Closing or switching tabs immediately releases camera tracks.
3. **Formal Assessment Upload (`/workspace#New-Assessment`):** Requires explicit consent attestation (`consent: true`), creating a `consent_records` database entry with timestamp and setting `retention_until` on the assessment record. Stored video (`recordings` bucket) and derived metrics remain private to `owner_id`.

## PHI-Scrubbed Audit Trails

`backend/store.py` (`audit`) records security-relevant actions (`patient.create`, `patient.delete`, `visit.upload`, `visit.cancel`, `visit.review`, `visit.video_access`, `visit.withdraw_consent`, `visit.delete`) into `audit_logs` and structured JSON stdout logs while scrubbing sensitive keys (labels, patient codes, notes, raw tokens, Authorization headers). Clinicians/operators can query their own owner-scoped trail via `GET /audit`.

## Consent Withdrawal & Deletion

- **`POST /visits/{id}/withdraw-consent`:** Marks the consent record withdrawn (`withdrawn_at`), deletes the assessment record and associated private video file, cancels any pending job, and logs the withdrawal event (`GET /visits/{id}` subsequently returns `404`).
- **`DELETE /visits/{id}`** & **`DELETE /patients/{id}`:** Permanently remove assessment/patient rows, pending job entries, and backing video storage after owner verification (`confirm()` dialog required in the workspace UI).
- **Backups & exports:** Point-in-time database backups, server log archives, and locally saved PDF printouts (`Print / Save PDF`) lie outside live database deletion. Operators must apply matching organizational backup expiration windows and clinical workstation PDF handling policies before deployment.

## Known Limitations

- No formal regulatory compliance (HIPAA, GDPR, India DPDP Act, MDR/FDA) is claimed. Deploying StrideGuard with identifiable human subjects requires IRB/ethics approval, institutional DPIA, TLS, MFA, and formal legal compliance governance.

## Related Documentation

- [Trust Boundaries Diagram](architecture/privacy-boundaries.md)
- [Service Boundaries & Operations](operations.md)
- [Security Policy](../SECURITY.md)
