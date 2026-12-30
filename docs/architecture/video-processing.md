# Diagram 6 — Video Processing Sequence

**Scope:** Chunked upload streaming, container validation, idempotent job creation, durable worker leasing, heartbeat extension, retry/recovery, and status retrieval (`backend/main.py`, `backend/store.py`, `backend/jobs.py`).

```mermaid
sequenceDiagram
  autonumber
  participant W as Clinician Browser
  participant API as FastAPI /patients/{id}/visits
  participant TMP as Temp Upload File
  participant ST as Private Storage
  participant DB as PostgreSQL / Job Queue
  participant WK as JobManager Worker

  W->>API: POST multipart video + setup + Idempotency-Key
  API->>DB: Check idempotency_key for owner
  alt Existing key found
    API-->>W: 200 Existing assessment
  else New upload
    API->>TMP: Stream 256 KiB chunks (abort > 100 MiB -> 413)
    API->>TMP: Probe header & PyAV stream/resolution/duration
    API->>DB: Insert assessment (queued) + consent_record
    API->>ST: Stream upload from temp file
    API->>DB: Insert assessment_jobs (queued, max_attempts=3)
    API->>DB: Insert audit_logs (assessment.upload)
    API-->>W: 202 Accepted (queued)
    WK->>DB: Claim job with worker_id + lease_expires_at
    loop Every 15s while running
      WK->>DB: Extend lease_expires_at (heartbeat)
    end
    WK->>ST: Stream video to worker temp file
    WK->>WK: Run MediaPipe + TUG analysis (bounded timeout)
    alt Transient error & attempts < max_attempts
      WK->>DB: Reset job to queued with exponential backoff
    else Deterministic failure or retries exhausted
      WK->>DB: Mark job & assessment failed
    else Analysis finished
      WK->>DB: Mark job complete, save result (complete/rejected)
    end
  end
```
