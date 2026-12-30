# Diagram 4 — TUG Assessment Workflow

**Scope:** End-to-end consented Timed Up and Go recording, upload, automated phase extraction, rejection handling, clinician verification, and PDF printing (`web/src/app/workspace/capture.tsx`, `backend/vision/pose.py`, `backend/biomechanics/tug.py`, `web/src/app/workspace/report.tsx`).

```mermaid
flowchart TD
  Select["Select / Register Patient"] --> Consent["1. Informed Recording Consent"]
  Consent --> Setup["2. Measure 3m Course & Chair / Turn Markers (>= 30% width)"]
  Setup --> Capture["3. Live Capture (Audio Go Cue) or File Upload (<= 100 MiB, <= 90s)"]
  Capture --> PreCheck{"Client + Server Validation Pass?"}
  PreCheck -->|"No"| Reject415["HTTP 413/415/422 Error"]
  PreCheck -->|"Yes"| Queued["Queued + Durable Job + Consent Record"]
  Queued --> Decode["PyAV Decode (<= 20 Hz, <= 9MP, Rotation Applied)"]
  Decode --> Gate{"Light, Fixed Camera, Single Body, >= 90% Visibility?"}
  Gate -->|"No"| Rejected["Status: rejected (Reason Stored, Unscored)"]
  Gate -->|"Yes"| Phases["6-Phase TUG Sequence (Standing -> Outbound -> Turning -> Returning -> Sitting -> Seated)"]
  Phases -->|"Missing Phase / Invalid Timings"| Rejected
  Phases -->|"All Phases Verified"| Complete["Status: complete (Provisional Metrics)"]
  Complete --> Review["Clinician Verifies Stopwatch, Go Cue, Seat Contact & Notes"]
  Review -->|"Older Adult & Verified"| Screen["Attach CDC 12s Screening Notice (Non-Diagnostic)"]
  Rejected --> Notes["Clinician Notes & Printable Evidence"]
  Screen --> Print["Print / Save PDF"]
```
