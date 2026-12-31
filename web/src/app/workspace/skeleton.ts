import {
  joints,
  segments,
  projected,
  reliable,
} from "../../components/pose/geometry";
export type Display = {
  mode: string;
  labels: boolean;
  mirror: boolean;
  selected?: number;
  guide: boolean;
  trail?: number[][][];
};
export function draw(
  canvas: HTMLCanvasElement,
  points?: number[][],
  display?: Display,
) {
  const c = canvas.getContext("2d")!,
    w = canvas.width,
    h = canvas.height;
  c.clearRect(0, 0, w, h);
  if (display?.guide) {
    c.save();
    c.setLineDash([8, 6]);
    c.strokeStyle = "#e2edf6be";
    c.lineWidth = 2;
    c.strokeRect(w * 0.045, h * 0.035, w * 0.91, h * 0.93);
    c.translate(w / 2, h / 2);
    const scale = Math.min(h, w * 1.8);
    c.scale(scale, scale);
    c.lineWidth = 0.003;
    c.setLineDash([]);
    c.globalAlpha = 0.48;
    c.beginPath();
    c.arc(0, -0.34, 0.054, 0, Math.PI * 2);
    c.stroke();
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(0, -0.28);
      c.lineTo(side * 0.11, -0.23);
      c.lineTo(side * 0.14, 0.02);
      c.lineTo(side * 0.105, 0.035);
      c.lineTo(side * 0.075, -0.13);
      c.lineTo(side * 0.07, 0.03);
      c.lineTo(side * 0.08, 0.4);
      c.lineTo(side * 0.025, 0.4);
      c.lineTo(0, 0.08);
      c.stroke();
    }
    c.restore();
  }
  if (!points?.length || display?.mode === "Original") return;
  const size = Math.max(w, h) / 68;
  if (display?.mode === "Trails")
    for (const id of [15, 16, 27, 28]) {
      c.strokeStyle = id % 2 ? "#8ca9ff" : "#f5be63";
      c.lineWidth = size * 0.22;
      c.beginPath();
      let prev = false;
      for (const row of display.trail ?? []) {
        const p = row[id];
        if (reliable(p)) {
          if (prev) c.lineTo(p[0] * w, p[1] * h);
          else c.moveTo(p[0] * w, p[1] * h);
          prev = true;
        } else prev = false;
      }
      c.stroke();
    }

  c.lineWidth = w / 330;
  c.strokeStyle = "#57E5C0";
  for (const chain of [
    [8, 6, 5, 4, 0, 1, 2, 3, 7],
    [9, 10],
    [11, 12, 24, 23, 11, 13, 15, 17, 19, 15, 21],
    [12, 14, 16, 18, 20, 16, 22],
    [23, 25, 27, 29, 31, 27],
    [24, 26, 28, 30, 32, 28],
  ]) {
    chain.slice(1).forEach((id, i) => {
      const a = points[chain[i]],
        b = points[id];
      if (!reliable(a) || !reliable(b)) return;
      c.strokeStyle =
        display?.selected === id || display?.selected === chain[i]
          ? "#8CA9FF"
          : "#57E5C0";
      c.beginPath();
      c.moveTo(a[0] * w, a[1] * h);
      c.lineTo(b[0] * w, b[1] * h);
      c.stroke();
    });
  }
  for (const [x, y, , v] of points) {
    if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>1||y<0||y>1)continue;
    c.fillStyle = display?.mode==="Confidence"
      ? v>=.8&&v<=1?"#57E5C0":v>=.55&&v<.8?"#F5BE63":"#ff737c"
      : v > 0.55 ? "#fff" : "#F5BE63";
    c.beginPath();
    c.arc(x * w, y * h, w / 220, 0, Math.PI * 2);
    c.fill();
  }

  if (!display) return;
  points.forEach((p, id) => {
    if (!reliable(p)) return;
    const x = p[0] * w,
      y = p[1] * h,
      selected = id === display.selected;
    if (selected) {
      c.beginPath();
      c.strokeStyle = "#8CA9FF";
      c.arc(x, y, size * 0.74, 0, Math.PI * 2);
      c.stroke();
    }
    const angle = projected(points, id, w, h);
    const angles = display.mode === "Angles" && angle !== undefined;
    if (angles) {
      const [a, b] = segments[id].map((k) =>
        Math.atan2((points[k][1] - p[1]) * h, (points[k][0] - p[0]) * w),
      );
      c.strokeStyle = "#f5be63";
      c.beginPath();
      c.arc(x, y, size * 1.45, a, b, Math.sin(b - a) < 0);
      c.stroke();
    }
    if (!selected && !angles && !(display.labels && segments[id])) return;
    const text =
      (selected || display.labels ? joints[id] : "") +
      (angles ? " " + angle + "°" : "");
    c.save();
    c.translate(x, y);
    if (display.mirror) c.scale(-1, 1);
    c.font = "600 " + size + "px sans-serif";
    const width = c.measureText(text).width + size * 0.75;
    const pos =
      (display.mirror ? w - x : x) + width + size > w ? -width - size : size;
    c.fillStyle = "#080c11df";
    c.fillRect(pos, -size * 1.45, width, size * 1.45);
    c.fillStyle = "#fff";
    c.fillText(text, pos + size * 0.35, -size * 0.4);
    c.restore();
  });
}
