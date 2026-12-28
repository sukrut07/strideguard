# Recording and interpretation

## Supervised protocol

Follow the [CDC STEADI Timed Up and Go sheet](https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-tug-508.pdf). Explain recording, microphone capture, retention and withdrawal. Obtain consent before opening the camera. Use a standard armchair and a clear level route. Measure three metres from the chair to a visible floor mark. Allow usual footwear and walking aid. A trained supervisor must remain beside the participant. Prioritise assistance over finishing the recording. If the supervisor is detected as another person, accept rejection and use independent observation. Never move the supervisor away to satisfy tracking.

Keep the camera fixed, level, perpendicular to the route and far enough away to show head and feet at both ends. Avoid wide-angle distortion. Film an initial seated hold, say Go, then observe rising, walking at a normal pace, turning at the line, returning and sitting back down. Start the stopwatch on Go and stop when seated again. Leave a seated tail. If the browser cue is delayed or inaudible, repeat under supervision. Check audio and set the true Go offset. Browser speech start is only an initial estimate. Stop and repeat a compromised trial when safe.

## Measurement pipeline

PyAV decodes presentation timestamps relative to the first video frame. The engine considers samples at least 49 ms apart, so frame controls navigate analysed samples. A source at 30 fps can yield roughly 15 samples per second. Unusual frame timing, audio offsets or rotation metadata require manual inspection. Coordinates are normalised to the displayed image. Preview mirroring only changes the display. Mark chair and line on the original frame. The signed coordinate (hip x minus chair x) divided by (line x minus chair x) supports either travel direction.

MediaPipe Full returns x, y, relative z and visibility for 33 points. Geometry uses pixel-scaled x and y. A minimum visibility of 0.55 on key joints, in-frame nose and ankles, brightness checks and single-person detection gate measurement. At least 90% of samples must have usable geometry. Gaps over 250 ms reject the trial. Short gaps are linearly interpolated for phase signals and a three-sample median filter reduces jitter. The replay retains raw detections. Phase correlation on downscaled grayscale images estimates camera shift. These heuristics can miss shake, subject swaps or partial occlusion.

## How to read results

- The manually verified cue starts the trial. Mean projected knee angle over 150° estimates standing. Hip movement beyond 13% marks outbound travel. The 90% and 89% crossings bound the turn zone with a required excursion to 96%. The zone includes slowing and reacceleration.
- Near the chair, knee angles under 145° and then 130° mark sitting and estimated seated return. Each transition requires about 120 ms of sustained evidence. Seat contact is inferred. The signed-off observer must check it against video and stopwatch.
- Walking speed averages the two central segments when each covers enough distance. Linear pixel scaling assumes negligible depth change. A manually confirmed three-metre path cannot correct perspective or establish metrological accuracy.
- Alternating peaks of ankle separation provide tentative step intervals. Intervals outside 0.25–1.6 seconds are excluded. At least three usable intervals per side are needed. Cadence equals 60 divided by mean interval. Variability is the population standard deviation divided by the mean, expressed as a percentage. Asymmetry is the absolute difference of side means relative to the pooled mean. Ankle extrema can differ from foot contacts.
- Tilt uses the shoulder and hip midpoints relative to image vertical. Rise onset delay uses a ten-degree change from the seated baseline. Delay can reflect cue timing or posture and cannot diagnose freezing.
- Screening is withheld unless the trial passes, the older-adult flag is set and a reviewer confirms validity. A time at or above 12 seconds prompts fall-risk review. No probability is inferred. A shorter time cannot exclude risk. Clear review confirmation if evidence is questionable.

Compare equivalent footwear, aids, assistance, chair, surface, route and camera placement. Record changes in the clinical note before interpreting a trend.
