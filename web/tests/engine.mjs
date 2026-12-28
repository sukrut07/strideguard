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
