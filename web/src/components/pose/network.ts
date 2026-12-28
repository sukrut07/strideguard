type Model = {
  mean: number[];
  scale: number[];
  window: number;
  weights: number[][][];
  bias: number[][];
  threshold: number;
};
export function valid(a: number[]) {
  return (
    Array.isArray(a) &&
    a.length === 5 &&
    Array.from(a).every((x) => Number.isFinite(x) && x >= 0 && x <= 180)
  );
}
export function predictor(model: Model) {
  const rows: number[][] = [];
  const layers = [
    new Float64Array(model.mean.length),
    ...model.bias.map((b) => new Float64Array(b.length)),
  ];
  return (a: number[]) => {
    if (!valid(a)) {
      rows.length = 0;
      return;
    }
    const n = model.window;
    rows.push(a.slice());
    if (rows.length > n) rows.shift();
    const x = layers[0];
    x.set(a);
    let hh = 0,
      kk = 0,
      hk = 0;
    for (let j = 0; j < 6; j++) {
      let min = Infinity,
        max = -Infinity,
        sum = 0,
        delta = 0,
        prev = 0;
      for (let i = 0; i < n; i++) {
        const r = rows[Math.max(0, i + rows.length - n)];
        const z = j === 5 ? r[2] - r[3] : r[j];
        min = Math.min(min, z);
        max = Math.max(max, z);
        sum += z;
        if (i) delta += Math.abs(z - prev);
        prev = z;
        if (j === 5) {
          const h = r[2] - x[7],
            k = r[3] - x[8];
          hh += h * h;
          kk += k * k;
          hk += h * k;
        }
      }
      if (j < 5) {
        x[5 + j] = sum / n;
        x[10 + j] = max - min;
        x[15 + j] = delta / (n - 1);
      } else {
        x[20] = Math.abs(prev);
        x[21] = max - min;
        x[22] = delta / (n - 1);
        x[23] = hk / Math.sqrt((n + hh) * (n + kk));
      }
    }
    for (let i = 0; i < x.length; i++)
      x[i] = (x[i] - model.mean[i]) / model.scale[i];
    for (let l = 0; l < model.weights.length; l++) {
      const input = layers[l],
        out = layers[l + 1],
        w = model.weights[l];
      out.set(model.bias[l]);
      for (let i = 0; i < input.length; i++)
        for (let j = 0; j < out.length; j++) out[j] += input[i] * w[i][j];
      if (l < model.weights.length - 1)
        for (let j = 0; j < out.length; j++) out[j] = Math.max(0, out[j]);
    }
    return 1 / (1 + Math.exp(-layers[layers.length - 1][0]));
  };
}

export function tracker(model: Model) {
  let sides = [predictor(model), predictor(model)],
    last = -Infinity,
    phase = "Unknown",
    reps = 0,
    since = 0,
    ema = 0,
    frames = 0,
    match = false;
  return (ms: number, left: number[], right: number[]) => {
    const ok = Number.isFinite(ms) && valid(left) && valid(right);
    if (!ok || ms <= last || ms - last > 500) {
      sides = [predictor(model), predictor(model)];
      phase = "Unknown";
      frames = 0;
      match = false;
      ema = 0;
      since = ms;
    }
    last = ok ? ms : -Infinity;
    if (!ok) return { phase, reps };
    const p = sides[0](left)!,
      q = sides[1](right)!;
    ema = frames ? 0.75 * ema + 0.25 * Math.min(p, q) : Math.min(p, q);
    frames++;
    match = ema >= model.threshold - (match ? 0.1 : 0);
    const knee = (left[3] + right[3]) / 2;
    const go = (s: string) => {
      phase = s;
      since = ms;
    };
    if (Math.abs(left[3] - right[3]) > 30) go("Unknown");
    else if (phase === "Unknown") {
      if (knee >= 160) go("Standing");
    } else if (ms - since >= 120) {
      if (phase === "Standing" && knee < 145) go("Descending");
      else if (phase === "Descending") {
        if (knee < 105 && match) go("Bottom");
        else if (knee >= 160) go("Standing");
      } else if (phase === "Bottom" && knee > 120) go("Ascending");
      else if (phase === "Ascending") {
        if (knee >= 160) {
          if (match && frames >= model.window) reps++;
          go("Standing");
        } else if (knee < 105) go("Bottom");
      }
    }
    return { phase, reps, match: frames >= model.window ? match : undefined };
  };
}
