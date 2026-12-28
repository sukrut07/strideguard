export const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
export const library = [
  [
    "chair-stand",
    "Chair stand",
    "How many times can a person stand in 30 seconds?",
    "The CDC STEADI 30-second chair stand uses a straight-backed chair without armrests and a 17-inch seat. A supervisor stands beside the participant. Begin seated with feet flat, arms crossed against the chest and hands on opposite shoulders. On Go, rise fully and sit repeatedly for 30 seconds.",
    "Time independently. If arms are needed to stand, stop and record zero. Count a final rise that is more than halfway complete when time expires. A clinician verifies the observed count before applying the published age and sex reference for ages 60–94. A below-average result prompts fall-risk review. No cutoff applies to custom durations.",
    "The live detector estimates knee extension and hip displacement. It cannot confirm chair contact, arm assistance or the halfway rule. Review the video or observe directly.",
  ],
  [
    "parkinsons-follow-up",
    "Parkinson’s follow-up",
    "Compare observed movement across visits.",
    "For people with an established care plan, a clinician may choose seated knee lifts and arm raises for observation. Match the duration, chair, camera and instructions. Record assistance, fatigue and the timing of usual medication. Follow the treating team’s instructions and stop if support is needed.",
    "Compare counts under similar conditions and inspect visibility before interpreting a difference. These are exploratory tasks. They do not implement a validated Parkinson’s rating scale. A movement count cannot determine the chance of developing Parkinson’s disease. Diagnosis requires clinical evaluation.",
  ],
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
