// Local research only. The application never selects a model from this script.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const base = process.env.TEST_WEB_ORIGIN || "http://localhost:3000";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const b = await chromium.launch({ args: ["--disable-webgl"] });
try {
  console.log(b.version());
  for (const [variant, path] of Object.entries({
    Lite: process.env.POSE_LITE,
    Full: "public/vision/pose.task",
    Heavy: process.env.POSE_HEAVY,
  })) {
    if (!path) {
      console.log(variant, "NOT TESTED");
      continue;
    }
    const p = await b.newPage();
    const c = await p.context().newCDPSession(p);
    await c.send("Performance.enable");
    const metrics = async () =>
      Object.fromEntries(
        (await c.send("Performance.getMetrics")).metrics
          .filter((m) => ["TaskDuration", "JSHeapUsedSize"].includes(m.name))
          .map((m) => [m.name, m.value]),
      );
    await p.route(base + "/lab", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: "<video muted playsinline></video>",
      }),
    );
    await p.route(base + "/vision.mjs", (r) =>
      r.fulfill({
        path: "node_modules/@mediapipe/tasks-vision/vision_bundle.mjs",
        contentType: "text/javascript",
      }),
    );
    await p.route(base + "/model.task", (r) => r.fulfill({ path }));
    await p.goto(base + "/lab");
    const before = await metrics();
    const result = await p.evaluate(
      async (clip) => {
        const { FilesetResolver, PoseLandmarker } = await import("/vision.mjs");
        const video = document.querySelector("video");
        video.src = "data:video/mp4;base64," + clip;
        await new Promise((res, rej) => {
          video.onloadeddata = res;
          video.onerror = () => rej(Error("decode failed"));
        });
        const start = performance.now();
        const model = await PoseLandmarker.createFromOptions(
          await FilesetResolver.forVisionTasks("/vision"),
          {
            baseOptions: { modelAssetPath: "/model.task", delegate: "CPU" },
            runningMode: "VIDEO",
            numPoses: 2,
          },
        );
        const init = performance.now() - start;
        const seen = Array(33).fill(0),
          times = [],
          jitter = [],
          depth = [];
        let detected = 0,
          full = 0,
          prior;
        const frames = 100;
        try {
          for (let i = 0; i < frames + 25; i++) {
            if (i < frames)
              await new Promise((res) => {
                video.onseeked = res;
                video.currentTime = ((i + 0.5) * video.duration) / frames;
              });
            const t = performance.now();
            const { landmarks } = model.detectForVideo(video, 100 + i * 67);
            const latency = performance.now() - t;
            const pose = landmarks.length === 1 ? landmarks[0] : null;
            if (i < frames) times.push(latency);
            if (pose) {
              if (
                pose.length !== 33 ||
                pose.some(
                  (p) => ![p.x, p.y, p.z, p.visibility].every(Number.isFinite),
                )
              )
                throw Error("Invalid landmarks");
              if (i < frames) {
                detected++;
                if (
                  [0, 11, 12, 23, 24, 25, 26, 27, 28].every(
                    (k) => pose[k].visibility >= 0.55,
                  )
                )
                  full++;
                pose.forEach((p, k) => {
                  if (p.visibility >= 0.55) seen[k]++;
                });
              } else if (prior && i > frames + 4) {
                pose.forEach((p, k) => {
                  const q = prior[k];
                  if (Math.min(p.visibility, q.visibility) >= 0.55) {
                    jitter.push(
                      Math.hypot(
                        (p.x - q.x) * video.videoWidth,
                        (p.y - q.y) * video.videoHeight,
                      ),
                    );
                    depth.push(Math.abs(p.z - q.z));
                  }
                });
              }
            }
            prior = pose;
          }
        } finally {
          model.close();
        }
        times.sort((a, b) => a - b);
        const mean = (a) =>
          a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
        return {
          width: video.videoWidth,
          height: video.videoHeight,
          init,
          mean: mean(times),
          p95: times[94],
          detected,
          full,
          seen,
          staticDeltaPx: mean(jitter),
          staticDeltaZ: mean(depth),
        };
      },
      (await import("node:fs")).readFileSync(
        "../data/pose_squats.mp4",
        "base64",
      ),
    );
    console.log(
      variant,
      JSON.stringify({ before, after: await metrics(), ...result }),
    );
    await p.close();
  }
} finally {
  await b.close();
}
