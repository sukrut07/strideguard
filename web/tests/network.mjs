import assert from "node:assert/strict";
import { predict } from "../src/components/pose/network.ts";
import model from "../src/components/pose/exercise.json" with { type: "json" };
import report from "../../docs/training.json" with { type: "json" };
assert.equal(report.loss.length, 35);
report.probes.forEach((v, i) =>
  assert(Math.abs(predict(v, model) - report.expected[i]) < 1e-10),
);
for (const v of [[], [1, 2, 3, 4, NaN], [1, 2, 3, 4, 181]])
  assert.equal(predict(v, model), undefined);
console.log(
  "Browser inference matches scikit-learn probes and rejects missing or invalid inputs",
);
