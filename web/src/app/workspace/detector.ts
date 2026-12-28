import { draw } from "./skeleton";

export type Reading = {
  status: string;
  advice: string;
  left?: number;
  hip?: number;
  leftLift?: number;
  rightLift?: number;
  leftArm?: number;
  rightArm?: number;
  right?: number;
  tilt?: number;
  visible: number;
  rate: number;
  coverage: number;
  frames: number;
  light: number;
};
type Point = number[];
function angle(a: Point, b: Point, c: Point, w: number, h: number) {
  const heading = (p: Point) =>
    Math.atan2((p[1] - b[1]) * h, (p[0] - b[0]) * w);
  return Math.round(
    (Math.acos(Math.cos(heading(a) - heading(c))) * 180) / Math.PI,
  );
}
export function monitor(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  audio: boolean,
  update: (reading: Reading) => void,
  fail: (message: string) => void,
) {
  let active = true,
    stream: MediaStream | undefined,
    model: import("@mediapipe/tasks-vision").PoseLandmarker | undefined,
    raf = 0;
  const stop = () => {
    active = false;
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach((t) => t.stop());
    model?.close();
    model = undefined;
    video.srcObject = null;
    draw(canvas);
  };
  function error(e: unknown) {
    if (!active) return;
    stop();
    fail(
      e instanceof DOMException && e.name === "NotAllowedError"
        ? "Allow camera" +
            (audio ? " and microphone" : "") +
            " access in the browser, then retry."
        : "Detector stopped. " + String(e),
    );
  }
  async function start() {
    if (!navigator.mediaDevices?.getUserMedia)
      throw Error("Use localhost or HTTPS in a camera-enabled browser.");
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 } },
      audio,
    });
    if (!active) {
      stop();
      return;
    }
    stream.getVideoTracks()[0].onended = () => error("Camera disconnected.");
    video.srcObject = stream;
    await video.play();
    const { FilesetResolver, PoseLandmarker } =
      await import("@mediapipe/tasks-vision");
    model = await PoseLandmarker.createFromOptions(
      await FilesetResolver.forVisionTasks("/vision"),
      {
        baseOptions: { modelAssetPath: "/vision/pose.task" },
        runningMode: "VIDEO",
        numPoses: 2,
      },
    );
    if (!active) {
      stop();
      return;
    }
    const probe = document.createElement("canvas");
    probe.width = 32;
    probe.height = 20;
    const ctx = probe.getContext("2d", { willReadFrequently: true })!;
    let previous = -1,
      last = -1,
      frames = 0,
      good = 0,
      windowStart = performance.now(),
      count = 0,
      rate = 0;
    function detect(now: number) {
      if (!active) return;
      try {
        if (
          video.readyState >= 2 &&
          video.currentTime !== previous &&
          now - last >= 70
        ) {
          previous = video.currentTime;
          last = now;
          const w = video.videoWidth,
            h = video.videoHeight;
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }
          ctx.drawImage(video, 0, 0, 32, 20);
          const light = Math.round(
            ctx
              .getImageData(0, 0, 32, 20)
              .data.reduce((a, b, i) => (i % 4 === 3 ? a : a + b), 0) / 1920,
          );
          const poses = model!.detectForVideo(video, now).landmarks;
          const p =
            poses.length === 1
              ? poses[0].map((k) => [k.x, k.y, k.z, k.visibility])
              : [];
          draw(canvas, p.length ? p : undefined);
          const visible = (k: Point) =>
            k[3] >= 0.55 && k[0] >= 0 && k[0] <= 1 && k[1] >= 0 && k[1] <= 1;
          const seen = (...ids: number[]) =>
            ids.every((i) => p[i] && visible(p[i]));
          let status = "Full body visible",
            advice =
              "Keep the camera level and fixed. Verify the chair and the entire three-metre path before recording.";
          if (light < 35) {
            status = "Increase lighting";
            advice =
              "Add even front lighting and avoid bright windows behind the participant.";
          } else if (poses.length > 1) {
            status = "Multiple people visible";
            advice =
              "Tracking is paused. Keep supervision in place. Reframe the camera or use manual observation.";
          } else if (!p.length) {
            status = "No participant detected";
            advice =
              "Point the camera at the participant. Check the lens and room lighting.";
          } else if (
            !seen(0, 11, 12, 23, 24, 25, 26, 27, 28) ||
            p[0][1] < 0.02 ||
            Math.max(p[27][1], p[28][1]) > 0.98
          ) {
            status = "Full body needed";
            advice = !seen(27, 28)
              ? "Include both ankles. Move the camera farther back or tilt it down."
              : "Fit head, shoulders, hips and both feet inside the frame. Check for obstructions.";
          }
          const ready = status === "Full body visible";
          frames++;
          count++;
          if (ready) good++;
          if (now - windowStart >= 1000) {
            rate = Math.round((1000 * count) / (now - windowStart));
            windowStart = now;
            count = 0;
          }
          const knee = (i: number) =>
            light >= 35 && seen(i, i + 2, i + 4)
              ? angle(p[i], p[i + 2], p[i + 4], w, h)
              : undefined;
          const mid = (i: number, axis: number) =>
            (p[i][axis] + p[i + 1][axis]) / 2;
          const tilt =
            light >= 35 && seen(11, 12, 23, 24)
              ? Math.round(
                  (Math.atan2(
                    Math.abs(mid(11, 0) - mid(23, 0)) * w,
                    (mid(23, 1) - mid(11, 1)) * h,
                  ) *
                    180) /
                    Math.PI,
                )
              : undefined;
          const torso = Math.max(0.04, midSafe());
          function midSafe() {
            return seen(11, 12, 23, 24) ? Math.abs(mid(23, 1) - mid(11, 1)) : 0;
          }
          const lift = (i: number) =>
            ready ? (p[i][1] - p[i + 2][1]) / torso : undefined;
          const arm = (i: number) =>
            ready && seen(i + 4) ? (p[i][1] - p[i + 4][1]) / torso : undefined;
          update({
            hip: ready ? mid(23, 1) : undefined,
            leftLift: lift(23),
            rightLift: lift(24),
            leftArm: arm(11),
            rightArm: arm(12),
            status,
            advice,
            left: knee(23),
            right: knee(24),
            tilt,
            visible: p.filter(visible).length,
            frames,
            rate,
            coverage: Math.round((100 * good) / frames),
            light,
          });
        }
        raf = requestAnimationFrame(detect);
      } catch (e) {
        error(e);
      }
    }
    raf = requestAnimationFrame(detect);
  }
  void start().catch(error);
  return stop;
}
