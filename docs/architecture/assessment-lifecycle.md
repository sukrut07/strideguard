# Diagram 8 — Assessment State Machine

**Scope:** Exact assessment and job lifecycle transitions implemented across [003_security_jobs_audit.sql](../../supabase/migrations/003_security_jobs_audit.sql), [backend/main.py](../../backend/main.py), and [backend/jobs.py](../../backend/jobs.py).

```mermaid
stateDiagram-v2
  [*] --> queued : "POST /patients/{id}/visits (202)"
  queued --> processing : "Worker claims job lease"
  queued --> cancelled : "POST /visits/{id}/cancel"
  processing --> queued : "Stale lease reclaimed or transient error (attempts < max)"
  processing --> complete : "Pose + 6-phase TUG checks pass"
  processing --> rejected : "Quality gate or TUG phase check fails"
  processing --> failed : "Validation error, timeout, or retries exhausted"
  processing --> cancelled : "POST /visits/{id}/cancel"
  complete --> complete : "PATCH /visits/{id} (reviewed=true/false + notes)"
  rejected --> rejected : "PATCH /visits/{id} (notes only, reviewed=false)"
  cancelled --> [*] : "DELETE /visits/{id} or withdraw-consent"
  failed --> [*] : "DELETE /visits/{id} or withdraw-consent"
  complete --> [*] : "DELETE /visits/{id} or DELETE /patients/{id}"
  rejected --> [*] : "DELETE /visits/{id} or DELETE /patients/{id}"
```

## Notes
- In local demo CLI runs only (`python -m backend.demo`), a separate non-TUG MediaPipe squat preview record is stored locally with `status = "pose only"`.
- `PATCH /visits/{id}` rejects `reviewed = true` (`HTTP 409`) whenever `status != "complete"`, and forbids reviewing `"failed"` records (`HTTP 409`).
