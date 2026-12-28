# StrideGuard workbench

## Choose the right workflow

| Goal | Entry | Retention |
|---|---|---|
| Check framing or inspect an individual joint | /live → Enable Camera | The browser holds recent readings in memory. No audio or recording. |
| Count a timed movement | /live → Timed actions | The session report remains in the tab until cleared or navigation. Save a PDF before leaving. |
| Review a supervised TUG | /workspace → New Assessment | After consent and submission the configured API holds the file and derived evidence until deletion. |
| Revisit a recording | Movement Analysis or Assessment History | A matching participant and visit are required. Reviewed assessments also appear under Clinical Reports. |

The local workspace is open to users of the computer. Keep it on loopback. The hosted studio listens to Supabase session changes and releases its camera when the signed-in account changes. Hosted sessions use deterministic guidance only. The free-text assistant is limited to the local installation. Neither route sends frames to a language model.

## Frame the camera

Ask permission first. Position a fixed camera far enough away to see the head and both feet with space above and below. Use a clear background and even lighting. Select the device in the camera controls. Switch lenses outside timed trials. Focus mode hides the inspector. Fullscreen expands the workbench and Escape leaves browser fullscreen where supported. Preview mirroring does not change measured body sides or recorded coordinates.

Use Original to inspect the scene, Skeleton for alignment, Skeleton only to hide video, Angles for joints or Trails for recent movement. Hiding video is a display preference. The detector still processes camera frames locally. The Joints panel provides keyboard selection and freezes recent landmark samples for inspection. This does not record video. Quality reports detector performance and interruptions. Low visibility, missing frames and multiple detections require operator review.

If startup fails, check browser camera permission, close competing camera applications and ensure the page runs on localhost or HTTPS. Retry after restoring vision assets with the README commands. An unanswered permission prompt may require dismissing the browser prompt. A model that takes longer than 30 seconds to initialise triggers retry. A running detector without a new processed frame for 6.5 seconds releases the stream. Switching away from the browser tab stops live preview.

## Review a recording

Use the formal assessment workflow for TUG. Verify consent, supervision, the physical three-metre distance, marker positions and the audible Go timestamp independently. Have a trained person supervise throughout. If the scene cannot be captured safely, stop. Never compromise supervision for single-person tracking. Review rejected recordings for capture problems. A rejection conveys no screening result.

Select a phase marker, chart point, sample-table time or previous/next sample to seek the recording. The cursor follows the nearest analysed sample. Source video can have more frames than the stored sample series. The overlay clears when the nearest sample is more than 150 ms away. Bilateral knee angles use image dimensions and visible landmarks. Hip position is the horizontal midpoint of the hips as a percentage of image width. Mean visibility averages the model's landmark visibility values. These quantities depend on viewpoint and cannot establish ground distance or diagnostic accuracy.

Save clinician observations before printing. Check timing against an independent stopwatch and confirm the protocol before marking a valid assessment reviewed. Compare reviewed visits for the same participant under similar conditions. Phase markers are read-only. The system does not maintain an audited correction history. When evidence is wrong, leave it unconfirmed and record the discrepancy.

## Navigation and accessibility

Use Control or Command plus K for workspace commands and patient search. Escape closes the dialog. Hash routes keep participant labels and notes out of URLs, but opaque record IDs can remain in browser history. Use a private workstation. Display preferences persist in local storage. Settings includes motion reduction, contrast and interface enlargement. Standard browser zoom and the OS motion preference also apply.

## Implementation map

- Public content lives in web/src/app/library.ts. The sitemap and llms.txt share this catalogue. Use NEXT_PUBLIC_SITE_URL for the deployed canonical origin. Public illustrations are labelled and separate from clinical data.
- The layout loads Work Sans locally. style.css contains base typography, colour and interaction tokens. lab.css, dashboard.css and live/studio.css scope page layouts. Live camera and report playback avoid decorative motion.
- workspace/detector.ts owns browser permissions, video frame scheduling, two-person detection, runtime selection and cleanup. components/camera/stage.tsx fits the video and canvas in one container. components/pose/geometry.ts handles projected angles and visibility.
- live/engine.ts evaluates timed actions. live/report.tsx renders printable session evidence. The formal TUG analysis runs separately in backend/vision and backend/biomechanics. No timed exercise result can populate a TUG report.
- workspace/clinic.tsx manages routes, patient selection and fetching. records.tsx handles review filters and comparisons. report.tsx loads Recharts and video only when an assessment opens. The activity dashboard counts rejected recordings separately from completed TUGs.
- backend/store.py selects notes with visit summaries while omitting frame arrays. The API still verifies ownership in hosted mode. Keep service credentials out of browser configuration.

## Remaining work

Browser inference currently runs on the main thread at a limited rate. A worker and a measured device matrix would improve performance assurance. Pose replay is two-dimensional. There is no validated three-dimensional reconstruction, identity matching after occlusion, independent automated disease prognosis or audited phase editing. Walking and step aggregates appear only when the backend supplies them. Raw contact labels and instantaneous speed curves are unavailable. Validate clinical use separately from software acceptance.
