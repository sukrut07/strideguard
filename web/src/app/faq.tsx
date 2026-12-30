import AccordionGallery from "../components/AccordionGallery";

export const faqTopics = [
  {
    label: "Setup",
    questions: [
      [
        "How do I start live detection?",
        "Choose Try live detection, then Enable Camera. Open Quality to check the view before a trial.",
      ],
      [
        "How do I record a test visit?",
        "Open the workspace, register a test code and select New assessment. Confirm consent and supervision before recording.",
      ],
      [
        "Do I need special equipment?",
        "A phone or webcam with a full-body view works for the preview. Formal tests also need the specified chair, course and independent timing.",
      ],
      [
        "Where should I place the camera?",
        "Keep it on a stable surface. Check the preview at both ends of the route so the person’s head and feet stay in frame.",
      ],
      [
        "Why is the camera preview blank?",
        "Check camera permission in your browser’s site settings. Close other apps using the camera, then reopen live detection.",
      ],
      [
        "What should stay outside the frame?",
        "Keep bystanders, name tags and paperwork out of view. Check the background at both ends of the route.",
      ],
    ],
  },
  {
    label: "Tracking",
    questions: [
      [
        "How do I inspect a single joint?",
        "Choose Joints in live detection. Select a landmark to see its visibility and recent coordinates.",
      ],
      [
        "Why do angles change with the camera view?",
        "The app estimates angles from a flat image. A limb pointing toward the camera can appear shorter. Keep the camera position consistent across visits.",
      ],
      [
        "What do the dots on the video mean?",
        "The dots show estimated body landmarks. The lines connect them so you can follow movement across frames.",
      ],
      [
        "Why does a joint disappear?",
        "A chair, walking aid or another body part can hide a joint. Check the camera angle and lighting before trying another recording.",
      ],
      [
        "What does pose coverage mean?",
        "It’s the percentage of sampled frames that contain landmarks. A high percentage doesn’t tell you whether every joint was located correctly.",
      ],
      [
        "How is the knee angle calculated?",
        "Two lines meet at the knee, one from the hip and one from the ankle. The angle between them approaches 180° as the leg straightens.",
      ],
    ],
  },
  {
    label: "Tests",
    questions: [
      [
        "Where is the turning point?",
        "Mark a visible line three metres from the armchair. Keep the chair and the line in view.",
      ],
      [
        "When does timing stop?",
        "Stop the stopwatch when the participant is seated again. Check this moment against the recording.",
      ],
      [
        "What does Timed Up and Go include?",
        "The walkthrough covers standing up, walking to the marker, turning, returning and sitting down. Open the assessment guide for the full protocol.",
      ],
      [
        "Can I explore the tests without a camera?",
        "Yes. Use the walking animation and the assessment walkthrough on this page. Both work without camera access.",
      ],
      [
        "Why keep a separate timer?",
        "The video estimate depends on the start and end frames. An independent time gives the reviewer a second measurement to check against the recording.",
      ],
      [
        "Can I use my usual walking aid?",
        "The CDC Timed Up and Go protocol allows a walking aid. Tell the supervisor what you use and record it when comparing visits.",
      ],
    ],
  },
  {
    label: "Results",
    questions: [
      [
        "How do I check a point on a graph?",
        "Open the recording and select a signal. Select a point on the chart to jump to that time in the video.",
      ],
      [
        "What does the squat benchmark measure?",
        "It measures how well a research classifier matches labeled exercise frames. It does not measure Timed Up and Go accuracy.",
      ],
      [
        "Can a recording diagnose a condition?",
        "No. StrideGuard is a research prototype for supervised review. It cannot diagnose disease or predict an individual fall.",
      ],
      [
        "Are the numbers on this page my results?",
        "No. The charts and pathway cards use examples. Open a recording in the workspace to see its measurements.",
      ],
      [
        "How do I compare two visits?",
        "Choose two reviewed assessments in the workspace. Check that the course, chair and test conditions match before comparing the times.",
      ],
      [
        "What if the video and stopwatch disagree?",
        "Check the cue and the seated finish against the recording. Flag any missing frames and keep both readings for review.",
      ],
    ],
  },
  {
    label: "Privacy",
    questions: [
      [
        "Can I explore without camera permission?",
        "Yes. The walkthrough, 3D movement model and example charts work without a camera.",
      ],
      [
        "Does camera access count as consent?",
        "No. Browser permission only enables the device. Ask the participant before starting the preview or recording a visit.",
      ],
      [
        "Can I use this without signing in?",
        "Yes. The temporary preview requires camera permission and participant consent. Saving an assessment is a separate workflow.",
      ],
      [
        "Does my video leave the browser?",
        "Live preview runs in your browser. The recording workflow sends consented videos to the configured assessment server.",
      ],
      [
        "What data can I use in the open demo?",
        "Use test data only. Keep real patient names, identifiable recordings and clinical records out of the open demo.",
      ],
      [
        "Is a test code enough to hide my identity?",
        "A code replaces a name. A video may still reveal a face, voice or location. Keep personal recordings out of the demo.",
      ],
    ],
  },
  {
    label: "Gait",
    illustration: "tracking-illustration",
    background: "#cfdefe",
    questions: [
      [
        "What does gait mean?",
        "Gait is the way you walk. Watch how each foot meets the floor, how long it stays there and how it moves forward.",
      ],
      [
        "What is cadence?",
        "Cadence counts steps per minute. For example, 52 steps in 30 seconds gives a cadence of 104 steps per minute.",
      ],
      [
        "How is a stride different from a step?",
        "A step goes from one foot touching down to the other touching down. A stride ends when the same foot touches down again.",
      ],
      [
        "What are stance and swing?",
        "During stance, the foot is on the ground. During swing, it moves through the air toward the next step.",
      ],
      [
        "What does the knee curve show?",
        "The curve shows how much the knee bends during a sample stride. A higher point means more bend.",
      ],
      [
        "Can I slow down a single step?",
        "Choose Walk in the movement model and select 0.5×. Choose a phase to pause the model there.",
      ],
    ],
  },
  {
    label: "Care",
    illustration: "team",
    background: "#f8ccdc",
    questions: [
      [
        "What can I bring to a follow-up visit?",
        "Bring a question about a daily activity, such as getting out of a chair. Note when it feels different and what support you use.",
      ],
      [
        "What could I ask about Parkinson’s disease?",
        "Ask whether pauses happen more often when starting to walk or when turning. A recording can help you point out the moment you mean.",
      ],
      [
        "What can I compare after a stroke?",
        "Look at how long it took to stand and whether you used the armrests or needed help. Discuss those differences with your rehabilitation team.",
      ],
      [
        "Can the camera tell if my knee hurts?",
        "No. A knee angle shows movement. Describe any pain or stiffness separately when discussing osteoarthritis.",
      ],
      [
        "How can I describe fatigue with MS?",
        "Note the time of day, any rest breaks and how walking felt. A video alone cannot show how tired you felt.",
      ],
      [
        "Does a faster walk mean I’m recovering?",
        "Timing alone cannot answer that. Discuss changes in comfort, support and daily activities with your care team.",
      ],
    ],
  },
  {
    label: "Reports",
    illustration: "results-illustration",
    background: "#c5eee6",
    questions: [
      [
        "What should I check before printing?",
        "Confirm the test code and visit date. Check the start cue, seated finish and phase timings against the recording and stopwatch.",
      ],
      [
        "Why is a measurement missing?",
        "The recording may lack enough visible landmarks or timing information. A missing value is different from a measured zero.",
      ],
      [
        "What belongs in the visit notes?",
        "Describe what you saw, such as a pause before turning or the use of an armrest. Use fictional details in the open demo.",
      ],
      [
        "What does provisional mean?",
        "The estimate still needs review. Check the timing and the recording before using it for a comparison.",
      ],
      [
        "How do I save a PDF?",
        "Open the report and choose Print. If your device offers Save as PDF, select it as the destination.",
      ],
      [
        "Can I share a demo report?",
        "Use fictional examples only. Check the preview for names, identifying notes or images before sharing.",
      ],
    ],
  },
];

export default function FAQ() {
  return (
    <section id="faq">
      <small>08 / FAQ</small>
      <h2>Before you start</h2>
      <AccordionGallery items={faqTopics} />
    </section>
  );
}
