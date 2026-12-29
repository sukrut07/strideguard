import { chromium } from "playwright";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const b = await chromium.launch({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--use-file-for-fake-video-capture=" + resolve("../data/motion.y4m"),
  ],
});
try {
  const p = await b.newPage({ viewport: { width: 1470, height: 850 } });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://localhost:3000/workspace");
  const nav = (name) =>
    p.locator(".rail").getByRole("button", { name, exact: true }).click();
  await nav("Live Detection");
  await p.getByText("Enable Camera", { exact: true }).click();
  await p.waitForFunction(() =>
    document.querySelector(".session-stats")?.innerText.includes("fps"),
  );
  const track = await p
    .locator("video")
    .evaluateHandle((v) => v.srcObject.getVideoTracks()[0]);
  const sidebar = p.getByRole("button", { name: "Toggle sidebar" });
  for (const width of [1470, 1280, 1024]) {
    await p.setViewportSize({ width, height: width === 1280 ? 720 : 768 });
    for (const hidden of [true, false]) {
      await sidebar.click();
      assert.equal(await p.locator(".rail").isHidden(), hidden);
      assert(
        await p
          .locator(".dock")
          .evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight),
      );
    }
  }
  await nav("AI Assistant");
  await p
    .locator(".tabstrip button[aria-pressed=true]")
    .filter({ hasText: "Assistant" })
    .waitFor();
  assert(
    await p
      .locator("video")
      .evaluate((v, t) => v.srcObject.getVideoTracks()[0] === t, track),
  );
  await nav("Live Detection");
  assert.equal(await track.evaluate((t) => t.readyState), "live");
  await nav("Settings");
  await p.locator(".pref-grid").waitFor();
  await p.waitForFunction((t) => t.readyState === "ended", track);
  await p.goBack();
  await p.locator(".desk").waitFor();
  assert.deepEqual(errors, []);
  console.log("Camera continuity, cleanup and history passed");
} finally {
  await b.close();
}
