# Diagram 2 — Container Architecture

**Scope:** Runtime containers, process responsibilities, storage layers, and internal worker threads in both Docker Compose hosted mode and explicit local demo mode.

```mermaid
flowchart TB
  subgraph Client["Browser Runtime"]
    UI["Next.js Client UI (React 19)"]
    MP["MediaPipe PoseLandmarker WASM/WebGL"]
    UI -->|"On-Device Frames"| MP
  end

  subgraph WebContainer["Web Container (:3000)"]
    Next["Next.js Server (SSR/SSG & Security Headers)"]
  end

  subgraph ApiContainer["API & Worker Container (:8000)"]
    FastAPI["FastAPI HTTP Endpoints"]
    Probe["PyAV Container Validator"]
    JobMgr["JobManager Dispatcher & ThreadPool"]
    PosePy["Python Pose + TUG Biomechanics Engine"]
    FastAPI --> Probe
    FastAPI -->|"Enqueue & Wake"| JobMgr
    JobMgr -->|"Lease + Heartbeat"| PosePy
  end

  subgraph DataLayer["Hosted Supabase / Local Demo Store"]
    DB[("PostgreSQL (patients, assessments, jobs, audit_logs, consent_records, clinicians)")]
    Bucket[("Private Recordings Storage")]
    LocalFS[("Local Loopback Store (data/open-demo)")]
  end

  UI -->|"Pages & Assets"| Next
  UI -->|"REST + Multipart Upload + Range Playback"| FastAPI
  FastAPI -->|"Hosted Mode"| DB
  FastAPI -->|"Hosted Mode"| Bucket
  JobMgr -->|"Hosted Mode"| DB
  PosePy -->|"Stream Clip"| Bucket
  FastAPI -->|"Explicit Local Demo Mode"| LocalFS
```
