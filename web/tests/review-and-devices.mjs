import assert from "node:assert/strict";
import {
  describeCameraInventory,
  formatTrackSummary,
  inferFacingFromLabel,
  isMobileDevice,
  nextCameraDevice,
} from "../src/app/workspace/devices.ts";
import {
  answerReviewQuestion,
  buildObjectiveSummaryNote,
  defaultChecklist,
  formatChecklistNote,
} from "../src/app/workspace/review-qa.ts";

// Verify mobile detection helper across SSR, coarse pointer, and desktop fallbacks.
assert.equal(isMobileDevice(), false);
const savedWindow = globalThis.window;
const savedNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");

globalThis.window = {
  matchMedia: (q) => ({ matches: q === "(pointer: coarse)" }),
};
assert.equal(isMobileDevice(), true);

globalThis.window = { matchMedia: () => ({ matches: false }) };
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: { maxTouchPoints: 5, userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8)" },
});
assert.equal(isMobileDevice(), true);

Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: { maxTouchPoints: 0, userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)" },
});
assert.equal(isMobileDevice(), false);

if (savedWindow === undefined) delete globalThis.window;
else globalThis.window = savedWindow;
if (savedNavigator) Object.defineProperty(globalThis, "navigator", savedNavigator);

// Verify camera label inference and switch ordering.
assert.equal(inferFacingFromLabel("camera2 0, facing back"), "environment");
assert.equal(inferFacingFromLabel("FaceTime HD Camera"), "user");
assert.equal(inferFacingFromLabel("USB Video Device"), undefined);

const multi = [
  { deviceId: "cam-a", kind: "videoinput", label: "USB Cam A" },
  { deviceId: "cam-b", kind: "videoinput", label: "USB Cam B" },
];
assert.equal(
  nextCameraDevice({
    active: true,
    selected: "environment",
    currentFacing: "environment",
    devices: multi,
  }),
  "user",
);
assert.equal(
  nextCameraDevice({
    active: true,
    selected: "user",
    currentFacing: "user",
    devices: multi,
  }),
  "environment",
);
assert.equal(
  nextCameraDevice({
    active: true,
    selected: "cam-a",
    currentDeviceId: "cam-a",
    devices: multi,
  }),
  "cam-b",
);
assert.equal(
  nextCameraDevice({
    active: true,
    selected: "mock-back-id",
    currentLabel: "camera2 0, facing back",
    devices: multi,
  }),
  "user",
);
assert.match(
  formatTrackSummary({ facingMode: "environment", width: 1280, height: 720, frameRate: 30 }),
  /Rear camera · 1280×720 · 30 fps/,
);
assert.match(
  formatTrackSummary({ width: 1280, height: 720, frameRate: 30 }, "user", "Front Camera"),
  /Front camera · 1280×720 · 30 fps/,
);
assert.equal(
  describeCameraInventory({
    mobile: true,
    permission: "denied",
    devices: [],
  }),
  "Mobile device detected · Camera blocked in browser settings",
);
assert.equal(
  describeCameraInventory({
    mobile: true,
    permission: "granted",
    devices: multi,
    active: true,
    settings: { facingMode: "environment", width: 1280, height: 720, frameRate: 30 },
  }),
  "Mobile device detected · 2 cameras detected · Rear camera · 1280×720 · 30 fps",
);

// Verify non-diagnostic review Q&A behavior.
const visit = {
  id: "v-1",
  created_at: "2026-12-31T10:00:00Z",
  patient: "p-1",
  status: "complete",
  reviewed: false,
  setup: {
    context: {
      aid: "Cane",
      pain: "2",
      fatigue: "1",
      footwear: "Walking shoes",
      assistance: "None",
      changes: "None",
      modifications: "",
      camera: "Side",
      verified: true,
    },
  },
  result: {
    events: { Cue: 2.0, Standing: 3.1, Turn: 7.4, Seated: 13.5 },
    frames: [
      { t: 1.0, knee: 165, points: [[0, 0, 0, 0.9]] },
      { t: 2.0, knee: 140, points: [] },
    ],
  },
  interpretation: {
    purpose: "Functional mobility from Go until seated again",
    review_status: "Pending",
    measurement_source: "Clinician entry and MediaPipe estimates",
    camera_estimates: { "TUG time (s)": 11.5 },
    assessment_type: "TUG",
    measured_values: { "Duration (s)": 11.4 },
    applicability: "STANDARD",
    protocol_status: "Standard",
    quality_status: "Visible",
    observations: ["Duration (s) · 11.4"],
    limitations: ["Video timing uses the entered Go cue."],
    reference_observation: "Below the 12 s screening threshold. Review with other findings.",
    reference_source: "https://www.cdc.gov/steadi/media/pdfs/STEADI-Assessment-TUG-508.pdf",
    reference_version: "STEADI-2017-v1",
    confounding_factors: [],
    previous_visit_comparison: {
      current_date: "2026-12-31T10:00:00Z",
      date: "2026-11-30T10:00:00Z",
      changed: ["aid"],
      metrics: {
        "Duration (s)": { previous: 12.2, current: 11.4, delta: -0.8, percent: -6.56 },
      },
    },
  },
};

const checklist = defaultChecklist(visit);
assert.equal(checklist.timingVerification, "Stopwatch and replay cross-checked");
const qNote = formatChecklistNote(visit, { ...checklist, contextNote: "Turns slowly" });
assert.match(qNote, /Pre-diagnosis review Q&A \(TUG\):/);
assert.match(qNote, /Operator review context: Turns slowly/);

const objNote = buildObjectiveSummaryNote(visit);
assert.match(objNote, /Objective session summary \(non-diagnostic/);
assert.match(objNote, /1\/2 sampled frames tracked/);

const diagAnswer = answerReviewQuestion(
  "Can you diagnose Parkinson's disease from this test?",
  visit,
  checklist,
);
assert.equal(diagAnswer.intent, "diagnosis");
assert.match(diagAnswer.answer, /cannot make a medical diagnosis/i);
assert.match(diagAnswer.answer, /Duration \(s\): 11\.4/);

const metricAnswer = answerReviewQuestion("Summarize measurements", visit, checklist);
assert.equal(metricAnswer.intent, "metrics");
assert.match(metricAnswer.answer, /11\.4/);
assert.match(metricAnswer.answer, /Below the 12 s screening threshold/);

const compAnswer = answerReviewQuestion("Compare with prior visit", visit, checklist);
assert.equal(compAnswer.intent, "comparison");
assert.match(compAnswer.answer, /12\.2 → 11\.4/);

console.log("Camera device helpers and non-diagnostic review Q&A passed");
