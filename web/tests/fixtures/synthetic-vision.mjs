// Only used in a disposable loopback build by synthetic-demo.mjs.
export const FilesetResolver = { forVisionTasks: async () => ({}) };
export const PoseLandmarker = {
  async createFromOptions(_, options) {
    const probe = await fetch(options.baseOptions.modelAssetPath, {
      method: "HEAD",
    });
    if (!probe.ok) throw Error("Synthetic asset check failed");
    let first;
    return {
      close() {},
      detectForVideo(_, time) {
        first ??= time;
        const flex = Math.floor((time - first) / 1200) % 2;
        const pose = Array.from({ length: 33 }, (_, i) => ({
          x: i % 2 ? 0.47 : 0.53,
          y: 0.27,
          z: 0,
          visibility: 0.99,
        }));
        pose[0].y = 0.12;
        for (const side of [0, 1]) {
          pose[13 + side].y = 0.39;
          pose[15 + side].y = 0.51;
          pose[31 + side].y = 0.93;
          pose[31 + side].x += 0.06;
        }
        for (const hip of [23, 24]) {
          pose[hip].y = flex ? 0.64 : 0.46;
          pose[hip + 2].x += flex ? 0.15 : 0;
          pose[hip + 2].y = 0.68;
          pose[hip + 4].y = 0.9;
        }
        return { landmarks: [pose] };
      },
    };
  },
};
