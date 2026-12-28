export function draw(canvas: HTMLCanvasElement, points?: number[][]) {
  const c = canvas.getContext("2d")!,
    w = canvas.width,
    h = canvas.height;
  c.clearRect(0, 0, w, h);
  if (!points) return;
  c.lineWidth = w / 330;
  c.strokeStyle = "#54f8d1";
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
      if (Math.min(a[3], b[3]) < 0.5) return;
      c.beginPath();
      c.moveTo(a[0] * w, a[1] * h);
      c.lineTo(b[0] * w, b[1] * h);
      c.stroke();
    });
  }
  for (const [x, y, , v] of points) {
    c.fillStyle = v > 0.55 ? "#fff" : "#ffac51";
    c.beginPath();
    c.arc(x * w, y * h, w / 220, 0, Math.PI * 2);
    c.fill();
  }
}
