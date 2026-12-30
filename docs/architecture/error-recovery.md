# Diagram 15 — Error Handling & Failure Recovery

**Scope:** Failure classification, bounded retries, lease recovery, client retry actions, and terminal clinical safety states across camera, uploads, and background jobs.

```mermaid
flowchart TD
  CamFail["Camera Failure (Denied / Disconnected / Stalled / 30s Timeout)"] --> CamRecover["Stop Tracks & Loops -> Stage ERROR -> Manual Retry Button"]
  UploadFail["Upload Failure (>100 MiB / Mismatched Container / Invalid Span)"] --> UploadReject["Abort Stream -> Clean Temp File -> HTTP 413/415/422"]
  StorageFail["Storage Write Error"] --> Rollback["Delete Temp File + Delete Assessment Row -> HTTP 503"]
  WorkerCrash["Worker Crash / Restart During Processing"] --> Reclaim["Startup / Sweep Reclaims Expired Lease"]
  Reclaim --> RetryCheck{"attempts < max_attempts (3)?"}
  RetryCheck -->|"Yes"| Backoff["Re-queue with Exponential Backoff"]
  RetryCheck -->|"No"| TerminalFail["Status: failed (Unreviewable, Clean Error Reason)"]
  DetError["Deterministic Media Error / Timeout"] --> TerminalFail
  UserCancel["Clinician Cancels Queued/Active Job"] --> Cancelled["Status: cancelled (Preserve Audit Record)"]
```
