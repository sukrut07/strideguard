# Roadmap

## Verified Foundation
- Fail-closed production auth boundaries with explicit loopback demo configuration.
- Durable PostgreSQL-backed assessment job queue with worker leases, heartbeats, cancellation, and retries.
- Streaming uploads (`256 KiB` chunks), PyAV container validation, signed short-lived playback tokens with HTTP `206` range streaming, consent records, and PHI-scrubbed audit logging.
- WCAG AA automated accessibility compliance (`0` measured `axe-core` violations across verified desktop/mobile themes), responsive layouts (`320–1920 px`), SEO metadata, and `15` validated technical architecture diagrams.

## Near-Term Engineering Priorities
1. **Containerized Media Worker Isolation:** Move PyAV/MediaPipe decoding out of API threads into a dedicated worker container with strict cgroup CPU/memory quotas and ephemeral temp filesystem limits.
2. **Browser Web Worker Pose Pipeline:** Offload MediaPipe browser landmark inference to a Web Worker / `OffscreenCanvas` to decouple frame cadence from main-thread React rendering.
3. **Clinician Provisioning Admin Workflow:** Add explicit multi-clinician administrative tooling or invite verification UI on top of `public.clinicians` (currently SQL/operator-provisioned).
4. **Screen-Reader & Physical Device QA Matrix:** Conduct manual VoiceOver/NVDA, iOS Safari, Android Chrome, and multi-camera lens-switch validation.

## Clinical & Research Validation Prerequisites (Blocked Until Studied)
1. **Prospective TUG Timing Validation:** Capture IRB-approved, consented participant recordings with synchronized stopwatch Go/sit annotations across blinded raters (`backend/ml/audit.py`).
2. **Exercise Recognition Generalization:** Collect participant-disjoint webcam squat & negative transition data (`twist`, `chair sit-to-stand`, `jumping jacks`) before considering releasing any ML classifier beyond research previews (`docs/optimization-report.md`, `docs/research-report.md`).
3. **Formal Compliance Review:** Complete institutional DPIA, TLS/HSTS, KMS key rotation, and regulatory assessment before handling identifiable clinical records.
