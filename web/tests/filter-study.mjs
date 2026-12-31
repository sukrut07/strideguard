import { smoother } from "../src/app/live/filters.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
for (const method of ["raw", "exponential", "One Euro", "Kalman"]) {
  const step = smoother(method);
  assert.equal(step(1, 0), 1);
  assert.equal(step(undefined, 40), undefined);
  assert.equal(step(0.2, 80), 0.2);
  assert.equal(step(0.9, 610), 0.9);
}
if (process.argv.includes("--study")) {
  const sequences = JSON.parse(readFileSync(0, "utf8"));
  for (const method of ["raw", "exponential", "One Euro", "Kalman"]) {
    let energy = 0,
      count = 0;
    const errors = Array(9).fill(0);
    for (const raw of sequences) {
      const step = smoother(method),
        y = raw.map((v, i) => step(v, i * 40));
      for (let i = 8; i < raw.length; i++) {
        energy += (y[i] - 2 * y[i - 1] + y[i - 2]) ** 2;
        count++;
        for (let k = 0; k < 9; k++) errors[k] += (y[i] - raw[i - k]) ** 2;
      }
    }
    console.log(
      method,
      count,
      Math.sqrt(energy / count),
      errors.indexOf(Math.min(...errors)) * 40,
    );
  }
}
