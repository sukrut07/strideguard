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
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  page.setDefaultTimeout(20000);
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype,
      read = proto.getImageData;
    window.probes = [];
    window.completed = 0;
    const Base = window.Worker;
    window.Worker = class extends Base {
      constructor(...args) {
        super(...args);
        this.addEventListener("message", (e) => {
          if (e.data?.poses) window.completed++;
        });
      }
    };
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
  if (process.env.TEST_CAMERA_RECOVERY) {
    await page.evaluate(() => {
      const devices = navigator.mediaDevices;
      const get = devices.getUserMedia.bind(devices);
      devices.getUserMedia = async () => {
        devices.getUserMedia = get;
        throw new DOMException("Denied", "NotAllowedError");
      };
    });
    await page.getByText("Enable Camera", { exact: true }).click();
    await page
      .getByText(/Allow camera access/)
      .first()
      .waitFor();
    await page.route("**/vision/pose.task", async (r) => {
      await new Promise((resolve) => setTimeout(resolve, 1600));
      await r.continue();
    });
    await page.getByText("Retry camera and model").click();
    await page.locator('[data-stage="LOADING_MODEL"]').waitFor();
  } else await page.getByText("Enable Camera", { exact: true }).click();
  await page.waitForFunction(() => window.probes.length >= 5);
  if (process.env.TEST_CAMERA_LAB) {
    await page
      .locator(".tabstrip")
      .getByText("Quality", { exact: true })
      .click();
    await page.getByLabel("Camera and path checked").check();
    await page.getByLabel("Display smoothing").selectOption("Kalman");
    await page.getByRole("button", { name: "Occlusion", exact: true }).click();
    const url = await page
      .getByText("Export 1 annotations")
      .getAttribute("href");
    const [mark] = JSON.parse(decodeURIComponent(url.split(",")[1]));
    assert.deepEqual(Object.keys(mark), ["ms", "status", "label"]);
    await page.getByText("Clear reference and annotations").click();
    await page
      .locator(".tabstrip")
      .getByText("Overview", { exact: true })
      .click();
    assert.equal(
      await page.locator("[data-runtime]").getAttribute("data-runtime"),
      "CPU worker",
    );
  }
  const track = await page
    .locator(".desk video")
    .first()
    .evaluateHandle((v) => v.srcObject.getVideoTracks()[0]);
  await page.evaluate(() => {
    window.completed = 0;
    window.probes.length = 0;
  });
  const seconds = Number(process.env.CAMERA_SECONDS || 10);
  assert(seconds >= 1 && seconds <= 300);
  await page.waitForTimeout(seconds * 1000);
  const n = await page.evaluate(() => window.probes.length);
  assert(n > 0);
  if (process.env.TEST_CAMERA_LAB) {
    const completed = await page.evaluate(() => window.completed);
    assert(Math.abs(completed - n) <= 1);
    console.log("Worker results/s", completed / seconds);
  }
  console.log(
    "Probe starts/s",
    n / seconds,
    await page
      .locator("[data-runtime]")
      .first()
      .evaluate((el) => el.dataset.runtime),
  );
  await page
    .getByRole("button", { name: "Stop camera", exact: true })
    .first()
    .click();
  await page.waitForFunction((t) => t.readyState === "ended", track);
  assert.deepEqual(errors, []);
  console.log("Track ended");
} finally {
  await browser.close();
}
