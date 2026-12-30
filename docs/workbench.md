# StrideGuard workbench

## Purpose and scope

This guide describes the clinician-facing live camera interface, recorded assessment workspace, navigation shortcuts, and visual accessibility behavior in the StrideGuard frontend. It covers browser-only observation workflows and how they separate from persisted clinical assessments.

## Relevant implementation files

- `web/src/app/layout.tsx` (navigation, `@fontsource-variable/dm-sans` + `@fontsource-variable/inter`, pre-paint theme script)
- `web/src/app/live/page.tsx` & `web/src/app/live/redirect.tsx` (`/live` noindex route redirecting to `/workspace#Live-Detection`)
- `web/src/app/live/live.tsx`, `web/src/app/live/engine.ts`, `web/src/app/live/report.tsx` (live tracking, timed actions, printable session report)
- `web/src/app/workspace/clinic.tsx`, `capture.tsx`, `report.tsx`, `overview.tsx`, `records.tsx`, `detector.ts`, `api.ts` (workspace shell, camera capture, server API client)

## Choose the right workflow

| Goal | Entry | Retention |
|---|---|---|
| Check framing or inspect an individual joint | `/workspace#Live-Detection` (or `/live` redirect) → Enable Camera | Browser holds recent readings in memory only. No audio or server recording. |
| Count a timed movement | `/workspace#Live-Detection` → Actions (`Chair stand`, `Knee bend`, `Arm raise`, `Seated march`) or CDC 30s | Session report remains in tab memory until reset or navigation. Save a PDF before leaving. |
| Review a supervised TUG | `/workspace#New-Assessment` | After explicit consent and submission, the backend stores the clip and derived evidence until deletion or consent withdrawal. |
| Revisit a recording | Movement Analysis, Assessment History, or Review queue | Matching participant and visit required. Reviewed assessments appear in Clinical Reports; `failed` and `cancelled` visits suppress review confirmation. |

Live Detection links resolve to `/workspace#Live-Detection` (`web/src/app/live` serves a `noindex, nofollow` redirect preserving existing bookmarks while keeping live detection inside the workspace shell). Explicit demo access requires `STRIDEGUARD_ENV=development` alongside `STRIDEGUARD_DEMO_MODE=true` on the backend and `NEXT_PUBLIC_DEMO_MODE=true` on the frontend, bound strictly to loopback. Hosted deployments fail closed until a valid Supabase Auth session and verified clinician record are present, and switch off the active camera stream if the signed-in account changes. Hosted sessions use deterministic guidance only; local Ollama/Qwen routing runs only on loopback installations when reachable. Neither route sends video frames to a language model.

## Frame the camera

Ask permission first. Position a fixed camera far enough away to see the head and both feet with space above and below. Use a clear background and even lighting. Select a specific camera lens before starting a timed trial (`devicechange` events refresh device lists cleanly). Focus mode hides the inspector. Fullscreen expands the workbench and `Escape` leaves fullscreen where supported. Preview mirroring changes only the visual mirror and preserves measured anatomical left/right coordinates.

Use **Original** to inspect the scene, **Skeleton** for alignment, **Skeleton only** to hide camera video locally, **Angles** for projected joints, or **Trails** for recent motion paths. Hiding video is a display preference only; local browser MediaPipe processing continues in memory. Selecting **Session report** scrolls smoothly to `#results` in-page without changing the URL hash or unmounting the active camera stream.

If model startup stalls longer than 30 seconds or initialization fails, the interface surfaces a manual **Retry** control instead of silently looping. Switching browser tabs or leaving the route stops the live camera tracks and releases listeners. A running detector with no processed frame for 6.5 seconds releases the stream to prevent hung hardware locks.

## Review a recording

Use `/workspace#New-Assessment` for formal Timed Up and Go evaluation. Verify participant consent, trained supervision alongside the participant, the physical three-metre path, camera marker alignment spanning at least 30% of frame width, and Go cue timing (`0.4–90 s`). Audio synthesis cue timing falls back deterministically when browser `speechSynthesis` callbacks do not fire cleanly.

In the report view, videos stream via short-lived signed HMAC `playback_token` URLs supporting HTTP `206 Partial Content` seeking (falling back to authenticated blob fetches only when needed). Select any phase marker, chart point, or sample row to seek. Projected 2D knee angles and horizontal hip progress depend on perpendicular framing and cannot establish 3D metrology or diagnosis. Rejected, failed, or cancelled recordings convey no clinical screening result, and failed/cancelled visits cannot be marked reviewed. Clinicians can cancel queued/processing jobs (`Cancel processing`), delete records (`Delete visit`), or purge data under withdrawn consent (`Withdraw consent & delete`).

## Navigation and accessibility

Use `Ctrl+K` / `Cmd+K` for workspace search and navigation (`Escape` closes). Hash fragments keep participant identifiers out of server URLs. Display preferences (theme, contrast, text enlargement, reduced motion, plain surfaces) persist in `localStorage` and apply before first paint via an inline initialization script without hydration mismatches. Dark, light, and high-contrast variants preserve interactive contrast targets, reduced motion pauses public video autoplay, and print stylesheets keep visit metadata visible for clinical PDF exports.

## Related documentation

- [Architecture overview](ARCHITECTURE.md)
- [Camera capture & biomechanics measurements](measurements.md)
- [Service boundaries & operations](operations.md)
- [Clinical limitations](CLINICAL-LIMITATIONS.md)
