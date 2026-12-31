import assert from "node:assert/strict";
import { Counter, SingleArmCounter, signal } from "../src/app/live/engine.ts";
const tasks = ["chair", "bend", "left", "right", "arms", "leftArm", "rightArm"];
const results = [];
function frame(task, active) {
  const extended = task === "chair" ? active : !active;
  return {
    status: "Full body visible",
    left: extended ? 170 : 90,
    right: extended ? 165 : 95,
    hip: extended ? 0.42 : 0.6,
    leftArm: active && task !== "rightArm" ? 0.35 : -0.9,
    rightArm: active && task !== "leftArm" ? 0.35 : -0.9,
    leftLift: active && task === "left" ? 0.24 : 0,
    rightLift: active && task === "right" ? 0.24 : 0,
  };
}
function run(task, label, phases, expected, n = 12) {
  const c = task.endsWith("Arm")
    ? new SingleArmCounter(task)
    : new Counter(task, true);
  let i = 0;
  for (const phase of phases) {
    for (let j = 0; j < n; j++) {
      const r = typeof phase === "number" ? frame(task, phase) : phase;
      c.feed(i++ / 20, r);
    }
  }
  results.push({
    task,
    label,
    expected,
    count: c.hits.length,
    valid: c.valid,
    total: c.samples,
  });
}
for (const task of tasks) {
  for (const n of [6, 12, 40]) run(task, "two cycles", [0, 1, 0, 1, 0], 2, n);
  run(task, "still", [0, 0, 0], 0);
  run(task, "no return", [0, 1], 0);
  run(task, "occluded", [0, 1, { status: "Obscured" }, 0], 0);
  run(task, "multiple", [0, 1, { status: "Multiple people visible" }, 0], 0);
  run(task, "partial", [0, { status: "Full body visible" }, 0], 0);
}
for (const task of ["left", "right", "leftArm", "rightArm"]) {
  const other = task.startsWith("left")
    ? task.replace("left", "right")
    : task.replace("right", "left");
  run(task, "other side", [0, frame(other, 1), 0], 0);
}
run(
  "bend",
  "walking proxy",
  [0, { ...frame("bend", 0), left: 120, right: 167 }, 0],
  0,
);
run(
  "bend",
  "camera translation",
  [0, { ...frame("bend", 0), hip: 0.65 }, 0],
  0,
);
run(
  "bend",
  "asymmetric extension",
  [0, { ...frame("bend", 1), left: 170 }, 0],
  0,
);
// Same projected knee trajectory, different intended activity. Do not treat this as classification.
run("bend", "sit and stand confound", [0, 1, 0], 0);
const matrix = [0, 0, 0, 0];
let absolute = 0,
  valid = 0,
  total = 0;
for (const r of results) {
  matrix[2 * Number(r.expected > 0) + Number(r.count > 0)]++;
  absolute += Math.abs(r.count - r.expected);
  valid += r.valid;
  total += r.total;
  if (!r.label.endsWith("confound"))
    assert.equal(r.count, r.expected, JSON.stringify(r));
}
console.log(
  JSON.stringify({ cases: results.length, matrix, absolute, valid, total }),
);
for (const task of tasks.slice(0, 5)) {
  const r = frame(task, 0);
  for (const key of Object.keys(r)) if (key !== "status") r[key] = NaN;
  assert.equal(signal(task, r), undefined, task + " non-finite input");
}
const c = new Counter("bend", true);
for (let i = 0; i < 30; i++) {
  const r = frame("bend", i >= 10 && i < 20);
  if (i < 10) delete r.hip;
  c.feed(i / 20, r);
}
assert.equal(c.hits.length, 0, "No count with missing baseline hip");
