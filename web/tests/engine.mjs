import assert from "node:assert/strict";
import { Counter, threshold, interpret } from "../src/app/live/engine.ts";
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
