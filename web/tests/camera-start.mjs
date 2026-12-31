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
