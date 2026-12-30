// Offline optical marker research only. Input is the output of mocap.encode.
// This API deliberately accepts no webcam or patient record objects.
export function summarizeWindow(frames, normalization) {
  const { mean, std, window, features } = normalization;
  const d = 66;
  if (
    features !== "all" ||
    window !== 64 ||
    mean.length !== d ||
    std.length !== d ||
    !Array.isArray(frames) ||
    frames.length !== window
  )
    throw new RangeError("Expected 64 optical samples");
  const result = new Float32Array(5 * d);
  for (let j = 0; j < d; j++) {
    if (!Number.isFinite(mean[j]) || !Number.isFinite(std[j]) || std[j] <= 0)
      throw new RangeError("Invalid scaler");
    let low = Infinity,
      high = -Infinity,
      avg = 0,
      m2 = 0,
      first,
      last;
    for (let i = 0; i < window; i++) {
      if (frames[i]?.length !== d || !Number.isFinite(frames[i][j]))
        throw new RangeError("Missing optical feature");
      const z = Math.fround(Math.fround(frames[i][j] - mean[j]) / std[j]);
      if (!Number.isFinite(z)) throw new RangeError("Invalid optical feature");
      low = Math.min(low, z);
      high = Math.max(high, z);
      if (!i) first = z;
      last = z;
      const delta = z - avg;
      avg += delta / (i + 1);
      m2 += delta * (z - avg);
    }
    result[j] = last;
    result[d + j] = avg;
    result[2 * d + j] = Math.sqrt(m2 / window);
    result[3 * d + j] = high - low;
    result[4 * d + j] = last - first;
  }
  return result;
}

export async function opticalPredictor(ort, bytes, normalization) {
  const threshold = normalization.threshold;
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1)
    throw new RangeError("Invalid threshold");
  const session = await ort.InferenceSession.create(bytes, {
    executionProviders: ["wasm"],
  });
  return {
    async predict(frames) {
      const x = summarizeWindow(frames, normalization);
      const result = await session.run({
        [session.inputNames[0]]: new ort.Tensor("float32", x, [1, x.length]),
      });
      const output = result[session.outputNames.at(-1)].data;
      const score = output.at(-1);
      if (!Number.isFinite(score)) throw new Error("Invalid model result");
      return { score, match: score >= threshold };
    },
    close: () => session.release(),
  };
}
