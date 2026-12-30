# Security Policy

## Scope & Supported Branches

Security updates target the active development line (`main`) of StrideGuard (`backend/`, `web/`, and `supabase/migrations/`).

> **Research notice:** StrideGuard is an engineering research prototype and is not certified or cleared as a medical device, nor has it undergone third-party HIPAA, GDPR, or DPDP regulatory certification.

## Architectural Security Boundaries

- **Fail-closed authentication:** Local unauthenticated access is permitted only when both `STRIDEGUARD_ENV=development` and `STRIDEGUARD_DEMO_MODE=true` are set explicitly alongside client-host/Origin loopback checks. Production (`STRIDEGUARD_ENV=production`) fails closed when authentication credentials are absent for protected records.
- **Clinician verification & ownership:** In hosted mode, FastAPI validates the Supabase Auth bearer token, checks trusted approval for clinical operations and scopes records by owner. Shared reports require explicit recipient grants. See the [guided workspace boundaries](docs/guided/README.md).
- **Private storage & short-lived playback tokens:** Recorded assessments are stored in a private bucket under `owner_id/assessment_id`. Playback requests authenticate via bearer token or signed short-lived HMAC `playback_token` with HTTP `206 Partial Content` streaming; public bucket URLs are never generated.
- **Media upload validation & resource limits:** Streaming uploads inspect container headers and probe actual media frames via PyAV (`100 MiB` max payload, `9 MP` max resolution, `90 s` max duration) before enqueueing background processing.
- **Security headers & SEO boundaries:** Next.js configures `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`, plus `X-Robots-Tag: noindex, nofollow` on `/workspace` and `/live`.

## Reporting a Vulnerability

Please do **not** open a public GitHub issue for security vulnerabilities, secret leaks, authorization bypasses, or privacy boundary bugs.

1. Prepare a clear reproduction including affected endpoint/component, prerequisites (local demo vs hosted), and impact.
2. Contact the repository maintainer directly via GitHub private vulnerability reporting / maintainer contact.
3. Do not attach real participant video or credentials in proof-of-concept payloads; use synthetic fixtures only.

See [docs/SECURITY.md](docs/SECURITY.md) and [docs/PRIVACY.md](docs/PRIVACY.md) for full technical threat controls.
