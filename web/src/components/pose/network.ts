// scikit-learn stores matrices in input-by-output order.
export function predict(
  angles: number[],
  model: { weights: number[][][]; bias: number[][] },
) {
  if (
    angles.length !== 5 ||
    angles.some((v) => !Number.isFinite(v) || v < 0 || v > 180)
  )
    return;
  let x = angles.map((v) => v / 180);
  for (const [layer, w] of model.weights.entries()) {
    x = model.bias[layer].map((bias, j) => {
      const z = x.reduce((total, v, i) => total + v * w[i][j], bias);
      return layer === model.weights.length - 1
        ? 1 / (1 + Math.exp(-z))
        : Math.max(0, z);
    });
  }
  return x[0];
}
