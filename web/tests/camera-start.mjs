import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { getEventListeners } from "node:events";

// Isolate startup from rendering and real camera access.
registerHooks({
  resolve(name, context, next) {
    if (name === "./skeleton")
      return {
        shortCircuit: true,
        url: "data:text/javascript,export function draw(){}",
      };
    return next(name, context);
  },
});
const { monitor } = await import("../src/app/workspace/detector.ts");
let timer;
globalThis.window = {
  setTimeout(callback, ms) {
    timer = { callback, ms };
    return 0;
  },
};
for (const event of ["timeout", "disconnect", "cancel"]) {
  const track = new EventTarget();
  const stream = { getVideoTracks: () => [track] };
  const video = {
    play: () => new Promise(() => {}),
    cancelVideoFrameCallback() {},
    requestVideoFrameCallback() {},
  };
  const errors = [];
  const stop = monitor(
    video,
    {},
    false,
    () => {},
    (msg) => errors.push(msg),
    { stream },
  );
  assert.equal(timer.ms, 15000);
  assert.equal(video.srcObject, stream);
  if (event === "timeout") timer.callback();
  else if (event === "disconnect") track.dispatchEvent(new Event("ended"));
  else stop();
  assert.equal(video.srcObject, null);
  assert.equal(getEventListeners(track, "ended").length, 0);
  timer.callback();
  assert.equal(errors.length, event === "cancel" ? 0 : 1);
  if (errors.length)
    assert.match(errors[0], event === "timeout" ? /timed out/ : /disconnected/);
}
console.log("Camera startup timeout, disconnect and cancellation passed");

// A late permission grant must not leave a device active.
globalThis.cancelAnimationFrame = () => {};
let grant;
Object.defineProperty(navigator, "mediaDevices", {
  configurable: true,
  value: {
    getUserMedia: () =>
      new Promise((resolve) => {
        grant = resolve;
      }),
  },
});
let stopped = 0;
const failures = [];
monitor(
  {},
  {},
  false,
  () => {},
  (msg) => failures.push(msg),
);
assert.equal(timer.ms, 45000);
timer.callback();
grant({
  getVideoTracks: () => [],
  getTracks: () => [{ stop: () => stopped++ }],
});
await new Promise((resolve) => setImmediate(resolve));
assert.equal(stopped, 1);
assert.match(failures[0], /permission timed out/);
navigator.mediaDevices.getUserMedia = async () => {
  throw new DOMException("denied", "NotAllowedError");
};
monitor(
  {},
  {},
  false,
  () => {},
  (msg) => failures.push(msg),
);
await new Promise((resolve) => setImmediate(resolve));
assert.match(failures[1], /Allow camera/);

const { ReadingWindow } = await import("../src/app/live/window.ts");
const ring = new ReadingWindow();
for (let i = 0; i < 130; i++) ring.push({ width: 100, height: 100, frames: i });
assert.equal(ring.latest().length, 120);
assert.deepEqual(
  ring.latest(3).map((r) => r.frames),
  [127, 128, 129],
);
ring.push({ width: 100, height: 200 });
assert.equal(ring.latest().length, 1);
console.log("Late grant, permission denial and bounded history passed");

for (const [name, message] of [
  ["NotFoundError", /No camera found/],
  ["NotReadableError", /Camera busy/],
  ["OverconstrainedError", /Camera unavailable/],
  ["AbortError", /startup interrupted/],
  ["SecurityError", /blocked by browser policy/],
]) {
  navigator.mediaDevices.getUserMedia = async () => {
    throw new DOMException("synthetic", name);
  };
  monitor({}, {}, false, assert.fail, (msg) => failures.push(msg));
  await new Promise((resolve) => setImmediate(resolve));
  assert.match(failures.at(-1), message);
}
Object.defineProperty(navigator, "mediaDevices", {
  configurable: true,
  value: undefined,
});
monitor({}, {}, false, assert.fail, (msg) => failures.push(msg));
await new Promise((resolve) => setImmediate(resolve));
assert.match(failures.at(-1), /localhost or HTTPS/);
console.log("All camera error taxonomy checks passed");
