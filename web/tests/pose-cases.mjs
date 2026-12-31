// Run the real monitor with synthetic camera and landmark boundaries.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { getEventListeners } from "node:events";
import { projected } from "../src/components/pose/geometry.ts";
const modules = {
  "./skeleton": "export function draw(){}",
  "@mediapipe/tasks-vision": `export const FilesetResolver={forVisionTasks:async()=>({})};
 export const PoseLandmarker={createFromOptions:globalThis.mockLoad}`,
};
registerHooks({
  resolve(n, c, next) {
    if (Object.hasOwn(modules, n))
      return {
        url: "data:text/javascript," + encodeURIComponent(modules[n]),
        shortCircuit: true,
      };
    return next(n, c);
  },
});
const { monitor } = await import("../src/app/workspace/detector.ts");
const track = new EventTarget(),
  video = {
    readyState: 2,
    currentTime: 1,
    videoWidth: 960,
    videoHeight: 540,
    play: async () => {},
    requestVideoFrameCallback(cb) {
      this.next = cb;
      return 1;
    },
    cancelVideoFrameCallback() {
      this.next = undefined;
    },
  };
let models = 0,
  loads = 0,
  light = 120,
  poses = [],
  reading;
const errors = [];
globalThis.mockLoad = async (_, { baseOptions }) => {
  assert.equal(baseOptions.delegate, "CPU");
  if (++loads === 1) throw Error("temporary model error");
  models++;
  return {
    detectForVideo: () => ({ landmarks: poses }),
    close() {
      models--;
    },
  };
};
globalThis.window = globalThis;
globalThis.document = Object.assign(new EventTarget(), {
  hidden: false,
  createElement: () => ({
    getContext: (type) =>
      type === "2d"
        ? {
            drawImage() {},
            getImageData: () => ({ data: new Uint8Array(2560).fill(light) }),
          }
        : null,
  }),
});
const stop = monitor(
  video,
  {},
  false,
  (r) => (reading = r),
  (m) => errors.push(m),
  {
    stream: { getVideoTracks: () => [track] },
    quality: { maxGapMs: 500, maxJump: 0.18, maxShoulderSpan: 0.4 },
  },
);
await new Promise((resolve) => setImmediate(resolve));
assert.deepEqual(errors, []);
assert.equal(loads, 2);
assert.equal(models, 1);
const body = Array.from({ length: 33 }, (_, i) => ({
  x: i % 2 ? 0.4 : 0.6,
  y: 0.3,
  z: 0,
  visibility: 0.99,
}));
body[0].y = 0.1;
for (const id of [23, 24]) {
  body[id].y = 0.5;
  body[id + 2].y = 0.7;
  body[id + 4].y = 0.9;
}
async function step(list, brightness = 120) {
  poses = list;
  light = brightness;
  video.currentTime += 0.1;
  await video.next(video.currentTime * 1000);
  assert.deepEqual(errors, []);
  return reading;
}
const problems = [];
function expect(name, actual, expected) {
  if (!Object.is(actual, expected)) problems.push({ name, actual, expected });
}
try {
  expect("empty", (await step([])).status, "No participant detected");
  expect("saturated empty frame", (await step([], 255)).left, undefined);
  expect("dark", (await step([body], 8)).left, undefined);
  expect("multiple", (await step([body, body])).visible, 0);
  expect("standing", (await step([body])).left, 180);
  const hidden = structuredClone(body);
  hidden[25].visibility = 0.1;
  expect("occluded knee", (await step([hidden])).left, undefined);
  expect("leave", (await step([])).hip, undefined);
  expect("reentry", (await step([body])).status, "Full body visible");
  const moved = body.map((p) => ({ ...p, x: p.x + 0.21 }));
  expect(
    "camera motion",
    (await step([moved])).status,
    "Check frame stability",
  );
  await step([body]);
  const bent = structuredClone(body);
  bent[25].x = 0.53;
  const a = await step([bent]);
  expect("pixel aspect", a.left, projected(a.points, 25, 960, 540));
  const mirrored = await step([bent.map((p) => ({ ...p, x: 1 - p.x }))]);
  expect("mirrored anatomical left", mirrored.left, a.left);
  expect("anatomical right", mirrored.right, 180);
  const collapsed = structuredClone(body);
  collapsed[25] = collapsed[23];
  expect("zero segment", (await step([collapsed])).left, undefined);
  const flat = structuredClone(body);
  flat[11] = flat[23];
  flat[12] = flat[24];
  await step([flat]);
  const r = await step([flat]);
  expect("zero torso tilt", r.tilt, undefined);
  expect("zero torso lift", r.leftLift, undefined);
  const invalid = structuredClone(body);
  invalid[26].visibility = 1.5;
  expect("invalid confidence", (await step([invalid])).right, undefined);
  // A 20 Hz video source should not quantize the 15 Hz setting down to 10.
  const baseline = reading.frames;
  for (let i = 0; i < 80; i++) {
    video.currentTime += 0.05;
    await video.next(video.currentTime * 1000);
  }
  assert(Math.abs(reading.frames - baseline - 60) <= 1);
  document.hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  video.currentTime += 8;
  document.hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  expect(
    "first frame after gap",
    (await step([body])).status,
    "Check frame stability",
  );
  expect("stable again", (await step([body])).status, "Full body visible");
  track.dispatchEvent(new Event("ended"));
  assert.match(errors[0], /disconnected/);
  assert.equal(models, 0);
  assert.equal(video.srcObject, null);
  assert.equal(getEventListeners(document, "visibilitychange").length, 0);
  assert.deepEqual(problems, []);
  console.log("Synthetic pose scenarios passed");
} finally {
  stop();
}
