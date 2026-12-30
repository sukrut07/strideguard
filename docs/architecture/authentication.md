# Diagram 5 — Authentication & Authorization Sequence

**Scope:** Hosted Supabase authentication, clinician verification, ownership enforcement, and signed media playback token flow (`web/src/app/workspace/clinic.tsx`, `backend/main.py`, `backend/store.py`).

```mermaid
sequenceDiagram
  autonumber
  actor C as Clinician
  participant W as Next.js Workspace
  participant SA as Supabase Auth
  participant API as FastAPI (auth / video_auth)
  participant DB as Supabase PostgreSQL

  C->>W: Sign in with email & password
  W->>SA: signInWithPassword()
  SA-->>W: Session + JWT access_token
  W->>API: GET /patients (Authorization: Bearer JWT)
  API->>SA: db.auth.get_user(token)
  alt Invalid or expired token
    SA-->>API: Auth Error
    API-->>W: 401 Sign in again
  else Auth service unreachable
    SA-->>API: Timeout / ConnectError
    API-->>W: 503 Authentication service unavailable
  else Valid user
    SA-->>API: User (id, email_confirmed_at, app_metadata)
    API->>DB: Verify email_confirmed_at & clinician role/table
    alt Unconfirmed or unprovisioned
      API-->>W: 403 Verified clinician account required
    else Provisioned clinician
      API->>DB: Select patients WHERE owner = user.id
      DB-->>API: Owner-scoped patients
      API-->>W: 200 Patients + X-Total-Count
    end
  end
  W->>API: GET /visits/{id} (Bearer JWT)
  API-->>W: Visit detail + short-lived HMAC playback_token
  W->>API: GET /visits/{id}/video?play=token (Range: bytes=...)
  API-->>W: 206 Partial Content (Private Video Stream)
```
