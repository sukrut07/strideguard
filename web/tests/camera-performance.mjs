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
  page.on("pageerror", (e) => console.error(e.message));
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype,
      read = proto.getImageData;
    window.probes = [];
    proto.getImageData = function (...args) {
      if (args[2] === 32 && args[3] === 20)
        window.probes.push(performance.now());
      return read.apply(this, args);
    };
  });
  await workspaceSession(page);
  await page
    .locator(".rail")
    .getByRole("button", { name: "Live Detection", exact: true })
    .click();
  await fillIntake(page, true);
  await page.getByText("Enable Camera", { exact: true }).click();
  await page.waitForFunction(() => window.probes.length >= 5);
  const track = await page
    .locator(".desk video")
    .first()
    .evaluateHandle((v) => v.srcObject.getVideoTracks()[0]);
  await page.evaluate(() => (window.probes.length = 0));
  await page.waitForTimeout(10000);
  const n = await page.evaluate(() => window.probes.length);
  assert(n > 0);
  console.log(
    "Probe starts/s",
    n / 10,
    await page.locator("[data-runtime]").getAttribute("data-runtime"),
  );
  await page
    .getByRole("button", { name: "Stop camera", exact: true })
    .first()
    .click();
  await page.waitForFunction((t) => t.readyState === "ended", track);
  console.log("Track ended");
} finally {
  await browser.close();
}
