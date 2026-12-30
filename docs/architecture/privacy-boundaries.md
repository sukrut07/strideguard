# Diagram 9 — Privacy & Trust Boundaries

**Scope:** Separation between ephemeral on-device live preview data, local AI routing, authenticated TUG storage, and exported printable reports.

```mermaid
flowchart TB
  subgraph BrowserBoundary["Browser-Only Boundary (Live Detection)"]
    Cam["Webcam Frames"] --> LocalPose["In-Browser PoseLandmarker"]
    LocalPose --> Ephemeral["In-Memory Trials & Charts (Lost on Tab Close)"]
    Ephemeral -->|"User Action Only"| LocalPDF["Local Browser Print / PDF"]
  end

  subgraph LocalAIBoundary["Loopback Assistant Boundary (Demo Mode Only)"]
    Question["Short Operator Question (<= 240 chars)"] --> Rules["Deterministic Rules / Local Ollama"]
    Rules -->|"Tool Label Only"| Ephemeral
  end

  subgraph HostedTrustBoundary["Authenticated Clinical Server Boundary"]
    AuthGate["Supabase JWT + Confirmed Email + Clinician Check"]
    Upload["Consented TUG Clip + Patient Code"] --> AuthGate
    AuthGate --> OwnerScope["Owner-Scoped API & Composite FK Isolation"]
    OwnerScope --> PrivateBucket["Private Bucket (recordings/owner_id/assessment_id)"]
    OwnerScope --> AuditTrail["Non-PHI Audit Log + Consent Record"]
    PrivateBucket -->|"Signed HMAC Playback Token (600s TTL)"| ClinicianReplay["Authenticated Range Video Replay"]
  end
```

## Boundary Guarantees
- Live camera frames on `/workspace#Live-Detection` never leave the browser and never enter `assessments` or `recordings`.
- Free-text Assistant queries omit raw video and are disabled in hosted mode (`404`).
- Printable PDFs contain sensitive session data outside server retention controls and carry explicit handling warnings.
