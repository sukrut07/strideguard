# Content Strategy & Clinical Messaging

## Purpose and Scope

Defines editorial structure, scientific accuracy standards, search intent alignment, and internal linking patterns across StrideGuard's public web pages and topic guides.

## Target Audiences

1. **Rehabilitation & Mobility Researchers:** Evaluating reproducible Timed Up and Go pipelines, monocular MediaPipe limitations, and benchmark isolation.
2. **Clinicians & Clinical Engineers:** Understanding setup ergonomics (camera perpendicularity, 3 m course layout, independent stopwatch timing) before evaluating the tool.

## Scientific Accuracy & Copy Guardrails

- **No diagnostic claims:** Public pages explicitly frame StrideGuard as a clinician-supervised research interface (`WebSite`, `SoftwareApplication`, `TechArticle`, and `Article` schemas omit fabricated patient counts, clinician testimonials, or accuracy badges).
- **Clear workflow distinction:** Copy consistently differentiates on-device live detection (`0` server storage, memory-only) from consented, recorded backend TUG assessments (`workspace`).
- **Accurate ML attribution:** Topic guides and verification copy describe both experimental optical marker models (`Extra Trees` and `3D CNN`) and the v2 browser `MLP` accurately, never implying clinical release readiness.

## Core Search Themes & Public Content Map

Public guides in `web/src/app/library.ts` cover:

- **Timed Up and Go & Fall-Risk Context:** CDC STEADI protocol mechanics, `>= 12 s` review gate, and supervisor responsibilities.
- **Computer Vision & Gait Kinematics:** Projected 2D knee flexion/extension, hip horizontal progression, step interval cadence/asymmetry, and occlusion constraints.
- **Pathway Guides:** Chair stand (including CDC 30-second chair stand reference bands), Parkinson's follow-up observations, stroke/multiple sclerosis mobility monitoring, camera setup, methodology, and testing evidence (`/testing`).

## Internal Linking Structure

- Navigation bar and footer link systematically across `/#product`, `/#workflow`, `/#pathways`, `/#research`, `/#faq`, `/documentation`, and `/testing`.
- Each `[topic]` page includes breadcrumb navigation (`Home / ...`), cross-links to related protocol/methodology guides, and clear calls to action pointing either to documentation or the clinician workspace.

## Related Documentation

- [SEO Architecture](SEO.md)
- [AI Discoverability](AI-DISCOVERABILITY.md)
- [Clinical Limitations](CLINICAL-LIMITATIONS.md)
