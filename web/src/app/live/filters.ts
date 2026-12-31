// Display only. Each coordinate owns its own state. Never extrapolate a gap.
export type Method = "raw" | "exponential" | "One Euro" | "Kalman";
export function smoother(method: Method) {
  let estimate = 0,
    previous = 0,
    velocity = 0,
    variance = 1,
    time = -Infinity;
  return (value: number | undefined, ms: number) => {
    const dt = (ms - time) / 1000;
    time = ms;
    if (value === undefined || !Number.isFinite(value)) {
      time = -Infinity;
      return undefined;
    }
    if (dt <= 0 || dt > 0.5 || method === "raw") {
      previous = estimate = value;
      velocity = 0;
      variance = 1;
      return value;
    }
    let gain = 0.35;
    if (method === "Kalman") {
      variance += dt;
      gain = variance / (variance + 0.25);
      variance *= 1 - gain;
    } else if (method === "One Euro") {
      const alpha = (cutoff: number) =>
        1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
      velocity += alpha(1) * ((value - previous) / dt - velocity);
      gain = alpha(1 + 2 * Math.abs(velocity));
    }
    previous = value;
    estimate += gain * (value - estimate);
    return estimate;
  };
}
