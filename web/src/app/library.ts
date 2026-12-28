export const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
export const library = [
  [
    "gait-analysis",
    "Gait analysis",
    "What changes between steps?",
    "A side view lets a reviewer compare forward travel and the projected motion of each ankle. StrideGuard estimates speed over the central stretch of each walking leg, leaving the chair and turn out of the calculation.",
    "Alternating peaks in ankle separation provide an estimate of step intervals. Cadence describes steps per minute. Variability describes how much intervals differ, while asymmetry compares the two sides. Short clips, walking aids and overlapping feet can make these estimates unreliable. Inspect the original video.",
  ],
  [
    "timed-up-and-go",
    "Timed Up and Go",
    "One chair, three metres and a turn.",
    "Set a standard armchair on a clear, level surface. Measure three metres to a visible line. Use regular shoes and the usual walking aid. Stay beside the participant. Stop immediately if support is needed.",
    "Begin seated against the chair back. On “Go”, rise, walk at a normal pace to the line, turn, return and sit back down. Time from Go until seated again with a stopwatch. For older adults a valid time of 12 seconds or longer warrants fall-risk review. A shorter time cannot establish safety.",
  ],
  [
    "rehabilitation",
    "Rehabilitation",
    "Compare visits under similar conditions.",
    "Repeat the same supervised protocol with consistent chair height, surface, footwear, walking aid and camera placement. Document changes in assistance, fatigue or pain in the visit note.",
    "Review total time alongside individual transitions. A longer turn can offset a quicker rise. Check the video before attributing a difference to treatment. A change in measured time alone does not establish a clinical improvement.",
  ],
  [
    "methodology",
    "Methodology",
    "How a recording becomes a timeline.",
    "A fixed camera views the measured path side-on. Mark the seated hip and turn line in the frame. MediaPipe Pose Landmarker Full estimates 33 landmarks. StrideGuard reads video timestamps and smooths short fluctuations before looking for an ordered sequence of posture and position changes.",
    "Knee extension marks standing. Hip travel identifies walking and the turn zone. Knee flexion near the chair estimates sitting. These projected angles and zone boundaries are approximations. Occlusion, camera motion and conflicting tracks can prevent analysis. A clinician must verify the cue, course, seat contact and independent timing before screening. This research software has no clinical accuracy claim.",
  ],
];
