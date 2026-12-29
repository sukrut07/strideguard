import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import * as ort from "onnxruntime-web/wasm";
import {
  opticalPredictor,
  summarizeWindow,
} from "../src/components/pose/optical.mjs";
import config from "../../docs/mocap/normalization.json" with { type: "json" };
const frames = Array.from({ length: 64 }, () => config.mean.slice());
assert.deepEqual(summarizeWindow(frames, config), new Float32Array(330));
assert.throws(() => summarizeWindow(frames.slice(1), config));
frames[0][0] = Infinity;
assert.throws(() => summarizeWindow(frames, config));
frames[0][0] = config.mean[0];
ort.env.wasm.numThreads = 1;
const model = await opticalPredictor(
  ort,
  readFileSync(new URL("../../docs/mocap/classifier.onnx", import.meta.url)),
  config,
);
try {
  const result = await model.predict(frames);
  assert(result.score >= 0 && result.score <= 1);
  assert.equal(result.match, result.score >= config.threshold);
  if (process.argv[2]) {
    const data = JSON.parse(readFileSync(process.argv[2]));
    let error = 0;
    for (const { frames, expected } of data)
      error = Math.max(
        error,
        Math.abs((await model.predict(frames)).score - expected),
      );
    console.log("Optical window parity", data.length, error);
    assert(error < 1e-4);
  }
} finally {
  await model.close();
}
console.log("Optical scaler, invalid features and ONNX inference passed");
