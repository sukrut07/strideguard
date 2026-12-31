import { draw } from "./skeleton";

export type Stage =
  | "IDLE"
  | "REQUESTING_PERMISSION"
  | "INITIALISING_CAMERA"
  | "LOADING_MODEL"
  | "CALIBRATING"
  | "TRACKING"
  | "DEGRADED"
  | "PAUSED"
  | "ERROR"
  | "STOPPED";
export type Reading = {
  points: number[][];
  width: number;
  height: number;
  ms: number;
  capturedAt?: number;
  latency: number;
  runtime: string;
  dropped?: number;
  interruptions: number;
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
  options: {
    quality?: { maxGapMs: number; maxJump: number; maxShoulderSpan: number };
    device?: string;
    stream?: MediaStream;
    state?: (s: Stage) => void;
    render?: (r: Reading) => void;
    speed?: number;
    adaptive?: boolean;
    onDevices?: (list: MediaDeviceInfo[]) => void;
  } = {},
) {
  let active = true,
    stream: MediaStream | undefined,
    model: import("@mediapipe/tasks-vision").PoseLandmarker | undefined,
    raf = 0,
    timeout = 0;
  let worker: Worker | undefined;
  let workerRuntime = "CPU";
  let cancelPending: (() => void) | undefined;
  function releaseWorker() {
    worker?.terminate();
    worker = undefined;
    cancelPending?.();
    cancelPending = undefined;
  }
  function exchange(frame?: ImageBitmap, time?: number) {
    return new Promise<
      import("@mediapipe/tasks-vision").NormalizedLandmark[][]
    >((resolve, reject) => {
      const target = worker!;
      const cancel = () =>
        reject(Error("Vision worker unavailable. Retry camera setup."));
      cancelPending = cancel;
      target.onerror = cancel;
      target.onmessage = ({ data }) => {
        cancelPending = undefined;
        if (data.ready) workerRuntime = data.delegate;
        if (data.failed) cancel();
        else resolve(data.poses ?? []);
      };
      target.postMessage({ frame, time }, frame ? [frame] : []);
    });
  }
  const native = typeof video.requestVideoFrameCallback === "function";
  const stage = (s: Stage) => {
    if (active) options.state?.(s);
  };
  const refreshDevices = () => {
    void navigator.mediaDevices
      ?.enumerateDevices()
      .then((list) => {
        if (active)
          options.onDevices?.(list.filter((d) => d.kind === "videoinput"));
      })
      .catch(() => {});
  };
  const disconnected = () =>
    error("Camera disconnected. Reconnect or switch cameras.");
  const stop = () => {
    active = false;
    clearTimeout(timeout);
    navigator.mediaDevices?.removeEventListener?.(
      "devicechange",
      refreshDevices,
    );
    if (native) video.cancelVideoFrameCallback(raf);
    else cancelAnimationFrame(raf);
    stream?.getVideoTracks()[0]?.removeEventListener("ended", disconnected);
    if (!options.stream) stream?.getTracks().forEach((t) => t.stop());
    releaseWorker();
    if (typeof document !== "undefined")
      document.removeEventListener("visibilitychange", watchVisibility);
    model?.close();
    model = undefined;
    if (stream && video.srcObject === stream) {
      video.srcObject = null;
      draw(canvas);
    }
  };
  function error(e: unknown) {
    if (!active) return;
    stage("ERROR");
    stop();
    const msg: Record<string, string> = {
      NotAllowedError:
        "Allow camera" +
        (audio ? " and microphone" : "") +
        " access in browser settings, then retry.",
      NotSupportedError:
        "Camera capture unsupported. Try a current browser with video access.",
      NotFoundError: "No camera found. Connect a camera, then retry.",
      NotReadableError: "Camera busy. Close other video apps and retry.",
      OverconstrainedError: "Camera unavailable. Select the default camera.",
    };
    fail((e instanceof DOMException && msg[e.name]) || String(e));
  }
  function watchVisibility() {
    if (!active) return;
    clearTimeout(timeout);
    if (!document.hidden)
      timeout = window.setTimeout(
        () => error("No new camera frames. Reconnect or retry."),
        6500,
      );
  }
  async function start() {
    if (!options.stream && !navigator.mediaDevices?.getUserMedia)
      throw Error("Use localhost or HTTPS in a camera-enabled browser.");
    stage("REQUESTING_PERMISSION");
    const device = options.device;
    timeout = window.setTimeout(
      () =>
        error(
          "Camera permission timed out. Check browser permissions and retry.",
        ),
      45000,
    );
    stream =
      options.stream ??
      (await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          ...(device && device !== "user" && device !== "environment"
            ? { deviceId: { exact: device } }
            : { facingMode: { ideal: device || "user" } }),
        },
        audio,
      }));
    if (!active) {
      stop();
      return;
    }
    clearTimeout(timeout);
    stage("INITIALISING_CAMERA");
    const [track] = stream.getVideoTracks();
    if (!track)
      throw Error("No active video track from selected camera. Retry.");
    if (track.readyState === "ended")
      throw Error("Camera disconnected. Reconnect or switch cameras.");
    track.addEventListener("ended", disconnected);
    timeout = window.setTimeout(
      () => error("Camera playback timed out. Reconnect or switch cameras."),
      15000,
    );
    video.srcObject = stream;
    navigator.mediaDevices?.addEventListener?.("devicechange", refreshDevices);
    refreshDevices();
    await video.play();
    if (!active) return;
    clearTimeout(timeout);
    stage("LOADING_MODEL");
    timeout = window.setTimeout(
      () =>
        error(
          "Model loading timed out. Check the local vision assets and retry.",
        ),
      30000,
    );
    let delegate: "CPU" | "GPU" = "CPU";
    if (
      options.adaptive &&
      typeof Worker !== "undefined" &&
      typeof OffscreenCanvas !== "undefined" &&
      typeof createImageBitmap === "function"
    ) {
      try {
        worker = new Worker(new URL("./pose.worker.ts", import.meta.url));
        await exchange();
      } catch {
        releaseWorker();
        if (!active) return;
      }
    }
    if (!worker)
      try {
        const { FilesetResolver, PoseLandmarker } =
          await import("@mediapipe/tasks-vision");
        const wasm = await FilesetResolver.forVisionTasks("/vision");
        if (!active) return;
        const load = (delegate: "GPU" | "CPU") =>
          PoseLandmarker.createFromOptions(wasm, {
            baseOptions: { modelAssetPath: "/vision/pose.task", delegate },
            runningMode: "VIDEO",
            numPoses: 2,
          });
        try {
          const gl = document.createElement("canvas").getContext("webgl2");
          if (!gl) throw Error("No WebGL2");
          // Software WebGL stalls live capture. Keep the renderer check local.
          const info = gl.getExtension("WEBGL_debug_renderer_info");
          const software =
            info &&
            /swiftshader|llvmpipe|software/i.test(
              gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
            );
          gl.getExtension("WEBGL_lose_context")?.loseContext();
          if (software) throw Error("Use CPU on software WebGL");
          model = await load("GPU");
          delegate = "GPU";
        } catch {
          if (!active) return;
          try {
            model = await load("CPU");
          } catch {
            if (!active) return;
            model = await load("CPU");
          }
        }
      } catch {
        throw Error(
          "Pose Full or WASM failed to load. Retry, or restore /vision assets using npm run assets.",
        );
      }
    if (!active) {
      stop();
      return;
    }
    stage("CALIBRATING");
    const origin = performance.now();
    let prior: Point[] = [];
    const limits = options.quality;
    let interruptions = 0,
      wasReady = false;
    document.addEventListener("visibilitychange", watchVisibility);
    watchVisibility();
    let cost = 0;
    let maxWidth = 960;
    let nextDue = 0;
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
    async function detect(now: number) {
      if (!active) return;
      try {
        if (
          video.readyState >= 2 &&
          video.currentTime !== previous &&
          now >= nextDue - 1
        ) {
          const gap = last < 0 ? 0 : now - last;
          previous = video.currentTime;
          last = now;
          const interval = Math.max(
            1000 / (options.speed || 15),
            options.adaptive ? cost * 1.1 : 0,
          );
          nextDue = !options.adaptive
            ? now + interval
            : Math.max(
                now + interval * 0.25,
                Math.min(now, nextDue || now) + interval,
              );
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
          const before = performance.now();
          let poses;
          if (worker) {
            const frame = await createImageBitmap(
              video,
              w > maxWidth
                ? {
                    resizeWidth: maxWidth,
                    resizeHeight: Math.round((h * maxWidth) / w),
                  }
                : {},
            );
            if (!active) {
              frame.close();
              return;
            }
            try {
              poses = await exchange(frame, before);
            } finally {
              frame.close();
            }
            if (!active) return;
          } else poses = model!.detectForVideo(video, before).landmarks;
          const latency = performance.now() - before;
          cost = cost ? 0.9 * cost + 0.1 * latency : latency;
          if (frames % 30 === 29)
            maxWidth = cost > 65 ? 640 : cost < 40 ? 960 : maxWidth;
          watchVisibility();
          const p =
            poses.length === 1
              ? poses[0].map((k) => [k.x, k.y, k.z, k.visibility])
              : [];
          if (!options.render) draw(canvas, p.length ? p : undefined);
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
          // Capture-only heuristic warnings. Never classify a condition from pose.
          if (limits && status === "Full body visible") {
            const jumps = [11, 12, 23, 24, 25, 26, 27, 28].filter(
              (i) =>
                prior[i] &&
                Math.hypot(p[i][0] - prior[i][0], p[i][1] - prior[i][1]) >
                  limits.maxJump,
            );
            if (gap > limits.maxGapMs || jumps.length) {
              status = "Check frame stability";
              advice =
                "Tracking changed abruptly. Secure the camera and review for missing frames or landmark jitter.";
            } else if (Math.abs(p[11][0] - p[12][0]) > limits.maxShoulderSpan) {
              advice =
                "Check the side view and keep the entire path in frame. Confirm the camera angle manually.";
            }
          }
          prior = p;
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
          if (!ready && wasReady) interruptions++;
          wasReady = ready;
          const reading: Reading = {
            points: p,
            width: w,
            height: h,
            ms: before - origin,
            capturedAt: before,
            latency,
            runtime: worker ? workerRuntime + " worker" : delegate,
            dropped: video.getVideoPlaybackQuality?.().droppedVideoFrames,
            interruptions,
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
          };
          options.render?.(reading);
          update(reading);
        }
        raf = native
          ? video.requestVideoFrameCallback(detect)
          : requestAnimationFrame(detect);
      } catch (e) {
        error(e);
      }
    }
    raf = native
      ? video.requestVideoFrameCallback(detect)
      : requestAnimationFrame(detect);
  }
  void start().catch(error);
  return stop;
}
