import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Video, ClipboardList } from "lucide-react";
import { library } from "../library";
import { modes, tasks, source } from "../live/engine";
import "./handbook.css";

const tug =
  "https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-tug-508.pdf";
const pose =
  "https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker/web_js";

const chapters = [
  {
    id: "start",
    title: "Choose a workflow",
    rows: [
      [
        "Try a recording first",
        "In the local demo, open Overview and choose View MediaPipe results. Play the squat clip, pause at a bend and compare the skeleton with the knee charts. This walkthrough needs no camera permission or patient registration.",
      ],
      [
        "Live Detection",
        "Use the camera for immediate feedback, timed actions and a temporary session report. You can switch between Live Detection and AI Assistant while keeping the same preview. Save a PDF before leaving the live tools.",
      ],
      [
        "New Assessment",
        "Use this workflow for a recorded Timed Up and Go (TUG) visit. It links a participant, recording, timing evidence and review notes. The recording goes to the assessment server for processing.",
      ],
      [
        "Before using the demo",
        "Use fictional patient codes and test footage only. Obtain consent for the specific activity and capture method. A supervising clinician decides whether a movement is appropriate. Stop if assistance is needed or consent is withdrawn.",
      ],
    ],
  },
  {
    id: "camera",
    title: "Set up the camera",
    rows: [
      [
        "1. Prepare the view",
        "Choose a clear, evenly lit area. Stabilize the camera and avoid facing a bright window. Keep names, screens, paperwork and bystanders out of view. A supervisor must remain close enough to help, even if that interrupts tracking.",
      ],
      [
        "2. Check the full movement",
        "Select Enable Camera and grant camera access. In Quality, check framing and lighting. Leave space above the head and below both feet. For arm raises, leave room for both wrists at the highest point. For a walk, check both ends of the course.",
      ],
      [
        "3. Verify the overlay",
        "Choose Skeleton and check that the dots follow the participant’s hips, knees and ankles. Compare with Original if a line appears misplaced. Mirror changes the preview orientation. Confirm the participant’s own left and right before reviewing a side.",
      ],
      [
        "4. Recheck after changes",
        "Recheck framing after moving the camera, switching lenses or changing from seated to standing. Use the framing guide in camera settings. Wait for Full body visible before starting a timed action.",
      ],
    ],
  },
  {
    id: "tools",
    title: "Use the live dashboard",
    rows: [
      [
        "Overview",
        "Check the current tracking status, landmark count, processing rate and preview duration. The camera starts only when you enable it. Use Stop camera to release it.",
      ],
      [
        "Joints",
        "Select a landmark to inspect its estimated position and visibility. If a point jumps, compare the skeleton to the camera image and check whether clothing, furniture or another limb obscures it.",
      ],
      [
        "Movement",
        "Follow both knee angles over recent samples. Inspect hip, arm and trunk measurements alongside the video. Trails show recent positions. A moving camera can produce apparent travel even when the participant is still.",
      ],
      [
        "Quality",
        "Inspect resolution, inference latency, browser frame drops and interruptions. If feedback lags, close other camera or video applications and check lighting before changing the movement.",
      ],
      [
        "Actions",
        "Choose a plan, review its movement instructions and select a test. Set the time and target where available. Confirm consent and supervision, then start the timed action. Begin at the tone after the three-second countdown.",
      ],
      [
        "Assistant",
        "Ask a specific question such as “Are both feet visible?” or “What are the current knee angles?” Compare the answer with Quality or Joints. Leave identifying details out of prompts. Use the supervising clinician for decisions about care.",
      ],
    ],
  },
  {
    id: "plans",
    title: "Run a session plan",
    rows: [
      [
        "Select a plan",
        "These examples organize the available tracking tasks. A condition label does not establish a diagnosis or prescribe exercise. Use only the tasks approved for this participant.",
      ],
      ...Object.entries(modes).map(([name, ids]) => [
        name,
        ids.map((id) => tasks[id][0]).join(" → "),
      ]),
      [
        "How a check appears",
        "Complete each movement and return to the starting position. The app evaluates the attempt when the timer ends. A standard action needs a valid trial and enough detected repetitions to meet its target. The next incomplete task is selected for review. Start it separately when ready.",
      ],
      [
        "When a trial is flagged",
        "Stopping early or detecting multiple people invalidates the attempt. The counter also requires at least 85% usable samples, an average of at least four valid samples per second and no tracked gap over 0.6 seconds. These are software quality rules. A failed check does not describe the person’s ability.",
      ],
      [
        "CDC chair stand protocol",
        "Use the dedicated 30-second mode and the CDC instructions linked below. The observer must verify the count and complete the review. The camera estimates knee movement and cannot verify every rule, including appropriate arm use.",
      ],
    ],
    link: [source, "CDC 30-second chair stand protocol (PDF)"],
  },
  {
    id: "signals",
    title: "Read the live metrics",
    rows: [
      [
        "Visible landmarks",
        "The count includes points inside the frame with a MediaPipe visibility score of at least 0.55. The maximum is 33. A high count can still hide an unreliable ankle or wrist, so inspect the specific joints used by the task.",
      ],
      [
        "Tracking rate and latency",
        "Frames per second measures how often the detector processes images. Latency measures the processing time for an inference in milliseconds. The preview can look smooth while the detector samples fewer frames.",
      ],
      [
        "Full-body coverage",
        "The percentage of processed frames that passed the full-body check since tracking began. For example, 90 accepted frames out of 100 give 90% coverage. The trial counter uses its own action-specific signal over the timed interval.",
      ],
      [
        "Knee angle and range",
        "The app uses the hip, knee and ankle in the two-dimensional image, accounting for frame width and height. A straight projected leg approaches 180°. A smaller angle indicates more bend in that view. Min and max are observed extremes, not a clinical range-of-motion exam.",
      ],
      [
        "Travel and gaps",
        "Travel in pixels depends on camera distance and resolution. A dash means a value is unavailable. Gaps in the knee traces indicate missing estimates. Never replace a gap with zero or interpret it as a pause in movement.",
      ],
      [
        "Example comparison",
        "If a knee reads 170° before a bend and 105° at the lowest visible point, the projected change is 65°. Check both frames for rotation or occlusion before comparing sides. This example does not set a target.",
      ],
    ],
    link: [pose, "MediaPipe Pose Landmarker reference"],
  },
  {
    id: "record",
    title: "Record a Timed Up and Go",
    rows: [
      [
        "1. Select the participant",
        "Open New Assessment and choose the correct patient code. If needed, use Register patient to create a test record. Explain video and audio capture, processing and storage before confirming consent.",
      ],
      [
        "2. Measure the course",
        "Use a standard armchair and mark a line three metres away on a clear, level path. Use regular footwear and the usual walking aid. Set a fixed side view that includes the chair, turn line and entire participant. Keep a stopwatch ready.",
      ],
      [
        "3. Capture the trial",
        "Start seated against the chair back. On “Go”, the participant rises, walks at their usual pace to the line, turns, returns and sits. Stay alongside for safety. Time independently from the cue until seated again. Include two seconds of stillness before and after the movement.",
      ],
      [
        "4. Check the file",
        "Live recording uses the microphone and speaks the cue. For an existing clip, choose MP4, WebM or MOV within 100 MiB and 90 seconds. Play it back to confirm the cue is audible and the return to the chair is visible.",
      ],
      [
        "5. Align the markers",
        "Move the teal marker to the seated hip and the gold marker to the measured turn line. They must span at least 30% of the image width. If they are too close, adjust the camera and recapture the measured course.",
      ],
      [
        "6. Verify the cue",
        "Pause at the audible “Go” and choose Use playback position, or enter the timestamp in seconds. This is the cue’s position in the file, not the elapsed walk time. Verify the markers and supervision, then select Analyse recording.",
      ],
    ],
    link: [tug, "CDC Timed Up and Go protocol (PDF)"],
  },
  {
    id: "review",
    title: "Review and export evidence",
    rows: [
      [
        "Find a visit",
        "Open Assessment History to locate a visit or Review queue to find work awaiting review. Confirm the participant code and date before editing notes. Check the reason displayed for a rejected recording before trying again.",
      ],
      [
        "Inspect the timeline",
        "Under Timestamped evidence, play the video or select a point on the chart to seek. Use Previous frame and Next frame to move between analysed samples. The sample interval can be longer than a single video frame. Slow playback for a closer look at turns and seat contact.",
      ],
      [
        "Choose a signal",
        "Left / right knee compares the projected angles. Angles shows knee and trunk values where available. Hip position is the horizontal midpoint of the hips as a percentage of frame width. Mean visibility averages the model’s landmark visibility estimates.",
      ],
      [
        "Check coverage",
        "Replay pose coverage counts samples with landmarks. It can reach 100% while one knee is obscured. Open Sample table for individual values and Landmark visibility for point-level estimates. Check the corresponding video before relying on a peak.",
      ],
      [
        "Verify timing",
        "Compare the Go cue, phases and final seat contact with independent stopwatch timing. For example, a cue at 2.0 seconds and seat contact at 13.5 seconds give 11.5 seconds elapsed. If the cue or endpoint is uncertain, document the issue and leave the verification box unchecked.",
      ],
      [
        "Save the review",
        "Record observations, assistance, walking aid and any interruptions. Select Save review. Use Print / Save PDF for a copy. Compare visits only after checking that the course, chair, camera position and support were comparable.",
      ],
    ],
  },
  {
    id: "privacy",
    title: "Manage privacy and settings",
    rows: [
      [
        "Live session",
        "The preview processes camera frames in the browser with the microphone off. A live action does not create a recorded visit. Export any needed session report before clearing attempts or navigating away.",
      ],
      [
        "Recorded visit",
        "The assessment workflow sends the submitted recording to the server. Closing a tab does not delete that visit. Follow the organization’s storage and access policies. Patient deletion is permanent and includes associated recordings and reports.",
      ],
      [
        "Display and navigation",
        "In Settings, hide the background pattern, increase contrast, enlarge the interface or reduce motion. Hide sidebar gives the preview more space on desktop. Use Show sidebar to restore navigation.",
      ],
      [
        "Camera and replay defaults",
        "Choose the opening live panel, mirror setting, overlay, labels and framing guide. Set a preferred chart and playback speed for reports. These preferences are browser-specific and take effect when the relevant tool next opens.",
      ],
    ],
  },
  {
    id: "troubleshooting",
    title: "Troubleshoot a session",
    rows: [
      [
        "The camera stays blank",
        "Check camera permission for this site and operating system. Close other apps using the camera, confirm the selected device and retry. If the browser blocks capture on a remote site, check that the address uses HTTPS.",
      ],
      [
        "The counter stays at zero",
        "Confirm the countdown finished and the correct task and side are selected. Check the starting posture, full-body status and relevant joints. Review whether the movement returned to the starting position. Never increase movement beyond the approved task to trigger a count.",
      ],
      [
        "The graph has sudden spikes",
        "Pause and compare the surrounding samples. Look for crossed legs, a blocked ankle or a camera shift. If the skeleton jumps to a different location, document the tracking error rather than treating the spike as a physical change.",
      ],
      [
        "The recording will not play",
        "Check the upload limits and confirm the file plays locally. For a browser codec error, try an H.264 MP4 copy. Recheck the audio cue and timing after any conversion.",
      ],
      [
        "The report is still processing",
        "Check the workspace connection and reopen the visit in Assessment History before submitting a duplicate. If the report shows a rejection reason, check that specific issue against the original clip.",
      ],
      [
        "The preview stopped after changing tabs",
        "Return to Live Detection and enable the camera again. Recheck framing. An interrupted timed action needs a fresh attempt if the supervisor agrees.",
      ],
    ],
  },
  {
    id: "limits",
    title: "Understand the evidence",
    rows: [
      [
        "What the model estimates",
        "MediaPipe estimates landmark locations. StrideGuard derives screen-plane angles and applies task-specific rules to movement sequences. Camera perspective, rotation, occlusion and lighting can change those estimates.",
      ],
      [
        "What a benchmark measures",
        "The research squat classifier answers whether a window resembles a squat recording. Its accuracy does not measure joint-location error, repetition accuracy or the probability of a medical condition. The experimental optical marker models (Extra Trees and 3D CNN) are separate from live camera tracking.",
      ],
      [
        "Where clinical judgment enters",
        "StrideGuard has no documented clinical validation for diagnosis or treatment decisions. Use the source video, the independent timer and a qualified reviewer. A completed checklist alone cannot establish safety or rule out fall risk.",
      ],
    ],
    link: [
      "https://github.com/sukrut07/strideguard/blob/main/docs/research-report.md",
      "Read the research report and limitations",
    ],
  },
];

export default function Handbook() {
  return (
    <>
      <div id="guide-top" className="manual-hero">
        <div>
          <small>StrideGuard · User guide</small>
          <h1>Documentation</h1>
          <p>
            Set up the camera, run a supervised session and check the evidence
            behind each result.
          </p>
          <div className="manual-actions">
            <Link href="/workspace#Live-Detection">
              <Video size={18} />
              Live detection
            </Link>
            <Link href="/workspace#New-Assessment">
              <ClipboardList size={18} />
              New assessment
            </Link>
          </div>
        </div>
        <Image
          src="/guide/setup-illustration.png"
          alt=""
          width={220}
          height={220}
        />
      </div>
      <div className="manual-layout">
        <aside>
          <strong>On this page</strong>
          {chapters.map(({ id, title }, i) => (
            <a key={id} href={"#" + id}>
              <span>{String(i + 1).padStart(2, "0")}</span>
              {title}
            </a>
          ))}
          <a href="#guides">
            <span>11</span>Related guides
          </a>
        </aside>
        <div className="manual-body">
          {chapters.map(({ id, title, rows, link }, i) => (
            <section key={id} id={id}>
              <h2>
                <span>{String(i + 1).padStart(2, "0")}</span>
                {title}
              </h2>
              <dl>
                {rows.map(([term, definition]) => (
                  <div key={term}>
                    <dt>{term}</dt>
                    <dd>{definition}</dd>
                  </div>
                ))}
              </dl>
              {link && (
                <a className="manual-source" href={link[0]}>
                  {link[1]} <ArrowUpRight size={16} />
                </a>
              )}
              <a className="manual-back" href="#guide-top">
                Back to contents ↑
              </a>
            </section>
          ))}
          <section id="guides">
            <h2>
              <span>11</span>Related guides
            </h2>
            <div className="manual-links">
              {library
                .filter(([slug]) => slug !== "documentation")
                .map(([slug, name, summary]) => (
                  <Link key={slug} href={"/" + slug}>
                    <strong>
                      {name} <ArrowUpRight size={16} />
                    </strong>
                    {summary}
                  </Link>
                ))}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
