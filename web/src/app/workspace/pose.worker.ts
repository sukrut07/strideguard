import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

type Delegate = "CPU" | "GPU";
let model: PoseLandmarker;
async function initialize() {
  const wasm = await FilesetResolver.forVisionTasks(
    new URL("/vision", self.location.origin).href,
  );
  const load = (delegate: Delegate) =>
    PoseLandmarker.createFromOptions(wasm, {
      baseOptions: {
        modelAssetPath: new URL("/vision/pose.task", self.location.origin).href,
        delegate,
      },
      runningMode: "VIDEO",
      numPoses: 2,
    });
  let selected: Delegate = "CPU";
  if (process.env.NEXT_PUBLIC_PROFILE_DELEGATES === "true") {
    const gl = new OffscreenCanvas(1, 1).getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    const hardware =
      gl &&
      info &&
      !/swiftshader|llvmpipe|software/i.test(
        gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
      );
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    if (hardware) {
      // Profile one delegate at a time. Discard all timing probes before tracking.
      const canvas = new OffscreenCanvas(640, 360);
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#808080";
      ctx.fillRect(0, 0, 640, 360);
      const probe = canvas.transferToImageBitmap();
      async function cost(delegate: Delegate) {
        const candidate = await load(delegate);
        try {
          candidate.detectForVideo(probe, 0);
          const times = [];
          for (let i = 1; i <= 5; i++) {
            const start = performance.now();
            candidate.detectForVideo(probe, i * 67);
            times.push(performance.now() - start);
          }
          return times.sort((a, b) => a - b)[2];
        } finally {
          candidate.close();
        }
      }
      try {
        if ((await cost("GPU")) < (await cost("CPU"))) selected = "GPU";
      } catch {
        selected = "CPU";
      } finally {
        probe.close();
      }
    }
  }
  model = await load(selected);
  self.postMessage({ ready: true, delegate: selected });
}
self.onmessage = async ({ data }) => {
  const frame: ImageBitmap | undefined = data.frame;
  try {
    if (!frame) await initialize();
    else
      self.postMessage({
        poses: model.detectForVideo(frame, data.time).landmarks,
      });
  } catch {
    self.postMessage({ failed: true });
  } finally {
    frame?.close();
  }
};
