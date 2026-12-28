import assert from "node:assert/strict";
import { predictor, tracker } from "../src/components/pose/network.ts";
import { projected } from "../src/components/pose/geometry.ts";
import model from "../src/components/pose/exercise.json" with { type: "json" };
import report from "../../docs/training.json" with { type: "json" };
const step = predictor(model);
assert.equal(report.threshold, model.threshold);
report.probes.forEach((row, i) =>
  assert(Math.abs(step(row) - report.expected[i]) < 1e-10),
);
for (const row of [
  null,
  [],
  new Array(5),
  [0, 0, NaN, 0, 0],
  [1, 2, 3, 4, Infinity],
  [1, 2, 3, 4, 181],
  [-1, 2, 3, 4, 5],
])
  assert.equal(step(row), undefined);
assert.equal(projected([], 25, 640, 480), undefined);
const points = [];
points[25] = [0.5, 0.5, 0, 1];
points[23] = [0.5, 0.2, 0, 1];
points[27] = [0.8, 0.5, 0, 1];
assert.equal(projected(points, 25, 640, 480, true), 90);
points[25][3] = 0.2;
assert.equal(projected(points, 25, 640, 480), undefined);
// Force positive evidence to isolate phase logic.
const track = tracker({ ...model, threshold: 0 });
let time = 0;
function feed(k) {
  const x = [30, 45, 130, k, 165];
  return track((time += 150), x, x);
}
for (let i = 0; i < 96; i++) feed(170);
assert.equal(feed(130).phase, "Descending");
assert.equal(feed(170).reps, 0);
assert.deepEqual(
  [130, 90, 90, 130, 170, 170].map((k) => feed(k).reps),
  [0, 0, 0, 0, 1, 1],
);
feed(130);
feed(90);
assert.equal(track((time += 150), [], []).phase, "Unknown");
assert.equal(feed(170).reps, 1);
console.log(
  "PASS · Python parity on 98 probes, invalid pose rejection and cycle transitions",
);
