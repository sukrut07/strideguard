import { chromium } from "playwright";
import assert from "node:assert/strict";
import { workspaceSession } from "./workspace-session.mjs";
import { fillIntake } from "./live-intake.mjs";
const browser = await chromium.launch({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--disable-webgl",
  ],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype,
      read = proto.getImageData,
      clear = proto.clearRect;
    let start;
    window.stats = { frames: 0, latency: 0, tracks: new Set(), peak: 0 };
    const s = window.stats;
    const get = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getUserMedia = async (options) => {
      const media = await get(options);
      for (const t of media.getTracks()) s.tracks.add(t);
      s.peak = Math.max(
        s.peak,
        [...s.tracks].filter((t) => t.readyState === "live").length,
      );
      return media;
    };
    proto.getImageData = function (...a) {
      if (a[2] === 32 && a[3] === 20) start = performance.now();
      return read.apply(this, a);
    };
    proto.clearRect = function (...a) {
      if (start && this.canvas.width > 100) {
        s.frames++;
        s.latency += performance.now() - start;
        start = undefined;
      }
      return clear.apply(this, a);
    };
  });
  await workspaceSession(page);
  await page
    .locator(".rail")
    .getByRole("button", { name: "Live Detection", exact: true })
    .click();
  await fillIntake(page, true);
  const cycles = Number(process.env.CYCLES || 1),
    seconds = Number(process.env.SECONDS_PER_RUN || 10);
  const loaders = page.locator('script[src*="/vision/vision_wasm"]');
  const initialLoaders = await loaders.count();
  for (let i = 1; i <= cycles; i++) {
    const started = Date.now();
    await page.getByText("Enable Camera", { exact: true }).click();
    await page.locator("[data-runtime]").waitFor();
    const init = Date.now() - started;
    const begin = Date.now();
    let previous = await page.evaluate(() => stats.frames);
    do {
      await page.waitForTimeout(
        Math.min(
          Number(process.env.SAMPLE_MS || 60000),
          Math.max(0, seconds * 1000 - (Date.now() - begin)),
        ),
      );
      if (process.env.COLLECT_GC) await cdp.send("HeapProfiler.collectGarbage");
      const result = await page.evaluate(() => ({
        frames: stats.frames,
        ms: stats.latency / stats.frames,
        drops: document.querySelector(".desk video").getVideoPlaybackQuality()
          .droppedVideoFrames,
        peak: stats.peak,
      }));
      const { metrics } = await cdp.send("Performance.getMetrics");
      console.log(
        i,
        init,
        Date.now() - begin,
        JSON.stringify(result),
        JSON.stringify(
          Object.fromEntries(
            metrics
              .filter((m) =>
                [
                  "JSHeapUsedSize",
                  "JSEventListeners",
                  "TaskDuration",
                  "Nodes",
                ].includes(m.name),
              )
              .map((m) => [m.name, m.value]),
          ),
        ),
      );
      assert(result.frames > previous);
      previous = result.frames;
      assert.equal(result.peak, 1);
    } while (Date.now() - begin < seconds * 1000 - 100);
    await page
      .getByRole("button", { name: "Stop camera", exact: true })
      .first()
      .click();
    await page.waitForFunction(() =>
      [...stats.tracks].every((t) => t.readyState === "ended"),
    );
    await page.evaluate(() => stats.tracks.clear());
    assert.equal(await loaders.count(), initialLoaders, "WASM loader retained");
  }
  assert.deepEqual(errors, []);
  console.log("PASS", cycles);
} finally {
  await browser.close();
}
