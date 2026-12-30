# Diagram 1 — System Context

**Scope:** High-level interaction boundaries between human operators, the StrideGuard browser application, FastAPI API/worker service, Supabase platform, local Ollama routing, and offline ML research pipelines.

```mermaid
flowchart LR
  Clinician["Clinician / Researcher"] -->|"HTTPS / Loopback Browser"| Web["Next.js Web Application"]
  Supervisor["Trained Supervisor + Participant"] -->|"Live Camera / Recorded Video"| Web
  Web -->|"Public Guides & Metadata"| Crawlers["Search & AI Crawlers"]
  Web -->|"Auth Session (JWT)"| SupaAuth["Supabase Auth"]
  Web -->|"Authenticated REST & Range Video"| Api["FastAPI Backend & Job Worker"]
  Api -->|"Service-Role Queries & Jobs"| SupaDb["Supabase PostgreSQL (RLS)"]
  Api -->|"Private Video Stream"| SupaStore["Supabase Storage (recordings bucket)"]
  Api -->|"Local Demo Intent Routing Only"| Ollama["Local Ollama (qwen2.5:0.5b)"]
  Researcher["ML Researcher (Offline)"] -->|"Training & Parity Scripts"| Research["Offline ML Lab (PyTorch / ONNX / sklearn)"]
```

## Notes
- **Clinical boundary:** Experimental ML artifacts under `backend/ml/` and `docs/mocap/` remain isolated from TUG clinical scoring.
- **Local demo boundary:** Ollama tool routing operates strictly in explicit local demo mode (`STRIDEGUARD_DEMO_MODE=true`) and never transmits patient records.
