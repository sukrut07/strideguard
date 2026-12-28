import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { predictor, tracker } from "../src/components/pose/network.ts";
import model from "../src/components/pose/exercise.json" with { type: "json" };
import ev from "../../docs/evaluation.json" with { type: "json" };
import train from "../../docs/training.json" with { type: "json" };
import baseline from "../../docs/baseline.json" with { type: "json" };
const path = (s) => new URL("../../" + s, import.meta.url);
const rows = readFileSync(path("data/training/test-angles.csv"), "utf8")
  .trim()
  .split("\n")
  .map((s) => s.split(",").map(Number));
assert.equal(rows.length, train.test);
const data = rows.map((r) => r.slice(0, 5));
const start = performance.now(),
  step = predictor(model);
step(data[0]);
const cold = (performance.now() - start) * 1000;
const predict = predictor(model);
data.forEach((a, i) => assert(Math.abs(predict(a) - rows[i][5]) < 1e-9));
function measure(fn) {
  const times = [];
  for (let pass = 0; pass < 5; pass++)
    for (const row of data) {
      const t = performance.now();
      fn(row);
      if (pass) times.push((performance.now() - t) * 1000);
    }
  times.sort((a, b) => a - b);
  return Object.fromEntries(
    [50, 95, 99].map((q) => [
      "p" + q,
      +times[Math.floor((times.length * q) / 100)].toFixed(3),
    ]),
  );
}
const track = tracker(model);
let time = 0;
const live = {
  node: process.version,
  parity: data.length,
  cold_us: cold,
  features_and_network_us: measure(step),
  bilateral_tracker_us: measure((a) => track((time += 33), a, a)),
};
const { precision, recall, f1, specificity, accuracy, balanced_accuracy } =
  ev.test;
const gates = {
  precision: precision >= 0.9,
  recall: recall >= 0.9,
  f1: f1 >= 0.9,
  specificity: specificity >= 0.97,
  accuracy: accuracy >= 0.95,
  balanced_accuracy: balanced_accuracy >= 0.93,
  external: ev.external.rate <= 0.01,
  latency: live.features_and_network_us.p95 <= 100,
};
const failed = Object.keys(gates).filter((k) => !gates[k]);
const [[tn, fp], [fn, tp]] = baseline.confusion;
const before = {
  precision: tp / (tp + fp),
  recall: tp / (tp + fn),
  f1: (2 * tp) / (2 * tp + fp + fn),
  specificity: tn / (tn + fp),
  accuracy: (tn + tp) / baseline.test,
};
const comparison = Object.entries(before).map(([k, v]) => [
  k,
  ...[v, ev.test[k], ev.test[k] - v, ev.test[k] / v - 1].map((n) =>
    (100 * n).toFixed(2),
  ),
]);
const result = {
  live,
  gates,
  comparison,
  saved: ev.test,
  external: ev.external,
};
if (process.argv.includes("--save"))
  writeFileSync(
    path("docs/benchmark.json"),
    JSON.stringify(result, null, 2) + "\n",
  );
if (process.argv.includes("--json")) console.log(JSON.stringify(result));
else {
  console.log("=== STRIDEGUARD / v2 / MLP 24-48-24-1 / RESEARCH ONLY ===");
  console.log(
    "SAVED   train / validation / test",
    train.training,
    train.validation,
    train.test,
    "epoch",
    train.curves[train.selected].best_epoch,
    "threshold",
    model.threshold.toFixed(4),
  );
  console.log(
    "F1 train / validation",
    ev.train.f1,
    ev.validation[train.selected].f1,
  );
  console.log("Metric             v1 %     v2 %   delta pp  relative %");
  for (const [key, ...values] of comparison)
    console.log(key.padEnd(15), values.map((s) => s.padStart(9)).join(" "));
  console.log(
    "Actual rows [other, squat]",
    baseline.confusion,
    "=>",
    ev.test.confusion,
  );
  console.log("External matches", ev.external.matches, "/", ev.external.rows);
  console.log("LIVE Node.js | no camera or rendering", live);
  console.log(
    failed.length
      ? "BLOCKED " + failed.join(", ")
      : "Engineering checks passed. Research only.",
  );
}
if (process.argv.includes("--gate") && failed.length) process.exitCode = 1;
