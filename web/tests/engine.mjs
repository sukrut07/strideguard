import assert from "node:assert/strict";
import {
  Counter,
  threshold,
  interpret,
  achieved,
  progress,
} from "../src/app/live/engine.ts";
for (const task of ["chair", "arms", "left", "right", "bend"]) {
  const c = new Counter(task);
  for (let i = 0; i < 100; i++) {
    const up = i % 50 >= 25;
    const extended = task === "bend" ? !up : up;
    c.feed(i / 10, {
      status: "Full body visible",
      left: extended ? 170 : 90,
      right: extended ? 170 : 90,
      hip: extended ? 0.42 : 0.6,
      leftArm: up ? 0.2 : -1,
      rightArm: up ? 0.2 : -1,
      leftLift: up ? 0.3 : 0,
      rightLift: up ? 0.3 : 0,
    });
  }
  const t = c.finish("Mobility review", 10, 2);
  assert.deepEqual(t.hits, [2.5, 7.5]);
  assert.match(interpret(t), /target met/);
  assert.ok(c.finish("Mobility review", 15, 2).issue);
  assert.ok(c.finish("Mobility review", 10, 2, true).issue);
}
assert.equal(threshold(59, "Men"), undefined);
assert.equal(threshold(95, "Women"), undefined);
assert.equal(threshold(64, "Men"), 14);
assert.equal(threshold(90, "Women"), 4);
assert.equal(threshold(74, "Women"), 10);
console.log(
  "Five action traces, tracking loss, interruption and age boundaries passed",
);
// Table transcription check and reference boundary tests, separate from video inference.
const bands = [
  [60, 14, 12],
  [65, 12, 11],
  [70, 12, 10],
  [75, 11, 10],
  [80, 10, 9],
  [85, 8, 8],
  [90, 7, 4],
];
for (const [start, men, women] of bands) {
  for (const age of [start, start + 4]) {
    for (const [group, cutoff] of [
      ["Men", men],
      ["Women", women],
    ]) {
      assert.equal(threshold(age, group), cutoff);
      const trial = {
        mode: "CDC chair stand",
        seconds: 30,
        hits: [],
        issue: "",
      };
      assert.doesNotMatch(interpret(trial), /Below the CDC|At or above/);
      for (const count of [cutoff - 1, cutoff]) {
        const reviewed = { ...trial, review: { age, group, cutoff, count } };
        assert.match(
          interpret(reviewed),
          count < cutoff ? /Below the CDC/ : /At or above/,
        );
        assert.doesNotMatch(
          interpret({ ...reviewed, issue: "Stopped early" }),
          /Below the CDC|At or above/,
        );
      }
    }
  }
}
console.log(
  "All CDC age bands, clinician confirmation and suppression checks passed",
);

for (const task of ["chair", "arms", "left", "right", "bend"]) {
  const counter = new Counter(task, true);
  for (let i = 0; i < 50; i++) {
    const raised = i >= 10 && i < 30;
    const extended = task === "bend" ? !raised : raised;
    counter.feed(i / 10, {
      status: "Full body visible",
      left: extended ? 170 : 90,
      right: extended ? 170 : 90,
      hip: extended ? 0.42 : 0.6,
      leftArm: raised ? 0.2 : -1,
      rightArm: raised ? 0.2 : -1,
      leftLift: raised ? 0.3 : 0,
      rightLift: raised ? 0.3 : 0,
    });
    if (i === 29) assert.equal(counter.hits.length, 0);
  }
  const trial = counter.finish("Mobility review", 5, 1);
  assert.deepEqual(trial.hits, [3]);
  assert.ok(achieved(trial));
  for (const patch of [
    { hits: [] },
    { target: 2 },
    { issue: "Stopped early" },
    { issue: "Insufficient continuous tracking" },
    { mode: "CDC chair stand" },
  ]) {
    assert.equal(achieved({ ...trial, ...patch }), false);
  }
  if (task === "chair") {
    const rows = [trial];
    assert.equal(progress(trial.mode, "arms", rows).next, "bend");
    assert.equal(
      progress("Multiple sclerosis", "left", rows).completed.size,
      0,
    );
    rows.push({ ...trial, task: "arms" }, { ...trial, task: "bend" });
    assert.equal(progress(trial.mode, "bend", rows).next, undefined);
  }
}
console.log(
  "Full cycles, incomplete attempts, review gates and plan progress passed",
);

import { SingleArmCounter } from "../src/app/live/engine.ts";
for (const side of ["leftArm", "rightArm"]) {
  const other = side === "leftArm" ? "rightArm" : "leftArm";
  const arm = new SingleArmCounter(side);
  let frame = 0;
  function hold(target, rest = -1) {
    for (let i = 0; i < 10; i++)
      arm.feed(frame++ / 20, {
        status: "Full body visible",
        [side]: target,
        [other]: rest,
      });
  }
  hold(-1);
  hold(-1, 0.5);
  hold(-1);
  hold(0.5);
  hold(0.5);
  assert.equal(arm.hits.length, 0);
  hold(-1);
  hold(-1);
  assert.equal(arm.hits.length, 1);
  hold(0.5);
  arm.feed(frame++ / 20, { status: "Obscured" });
  hold(-1);
  assert.equal(arm.hits.length, 1);
}
console.log(
  "Left/right isolation, return, hold and interrupted attempts passed",
);
