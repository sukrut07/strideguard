import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

let model: PoseLandmarker;
self.onmessage = async ({ data }) => {
  const frame: ImageBitmap | undefined = data.frame;
  try {
    if (!frame) {
      const wasm = await FilesetResolver.forVisionTasks(
        new URL("/vision", self.location.origin).href,
      );
      model = await PoseLandmarker.createFromOptions(wasm, {
        baseOptions: {
          modelAssetPath: new URL("/vision/pose.task", self.location.origin)
            .href,
          delegate: "CPU",
        },
        runningMode: "VIDEO",
        numPoses: 2,
      });
      self.postMessage({ ready: true });
    } else {
      self.postMessage({
        poses: model.detectForVideo(frame, data.time).landmarks,
      });
    }
  } catch {
    self.postMessage({ failed: true });
  } finally {
    frame?.close();
  }
};
