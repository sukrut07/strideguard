export const joints = [
  "Nose",
  ...["Left", "Right"].flatMap((s) =>
    ["inner eye", "eye", "outer eye"].map((n) => s + " " + n),
  ),
  ...[
    "ear",
    "mouth",
    "shoulder",
    "elbow",
    "wrist",
    "little finger",
    "index finger",
    "thumb",
    "hip",
    "knee",
    "ankle",
    "heel",
    "foot index",
  ].flatMap((n) => ["Left " + n, "Right " + n]),
];
export const segments: Record<number, [number, number]> = {
  11: [13, 23],
  12: [14, 24],
  13: [11, 15],
  14: [12, 16],
  23: [11, 25],
  24: [12, 26],
  25: [23, 27],
  26: [24, 28],
  27: [25, 31],
  28: [26, 32],
};
export function reliable(p?: number[]) {
  return (
    !!p &&
    p[3] <= 1 &&
    p[3] >= 0.55 &&
    p[0] >= 0 &&
    p[0] <= 1 &&
    p[1] >= 0 &&
    p[1] <= 1
  );
}
export function projected(
  points: number[][],
  id: number,
  w: number,
  h: number,
  precise = false,
) {
  const pair = segments[id],
    b = points[id];
  if (!pair || !reliable(b) || !pair.every((k) => reliable(points[k]))) return;
  const dirs = pair.map((k) => [
    (points[k][0] - b[0]) * w,
    (points[k][1] - b[1]) * h,
  ]);
  if (dirs.some((v) => Math.hypot(...v) < 1)) return;
  const degrees =
    (Math.acos(
      Math.cos(
        Math.atan2(dirs[0][1], dirs[0][0]) - Math.atan2(dirs[1][1], dirs[1][0]),
      ),
    ) *
      180) /
    Math.PI;
  return precise ? degrees : Math.round(degrees);
}
export function contain(width: number, height: number, w: number, h: number) {
  const scale = Math.min(width / w, height / h);
  return {
    width: w * scale,
    height: h * scale,
    left: (width - w * scale) / 2,
    top: (height - h * scale) / 2,
  };
}
