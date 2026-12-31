import { fillIntake } from "./live-intake.mjs";
import { chromium } from "playwright";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const b = await chromium.launch({
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    ...(process.env.SYNTHETIC_POSE
      ? []
      : ["--use-file-for-fake-video-capture=" + resolve("../data/motion.y4m")]),
  ],
});
try {
  const p = await b.newPage();
  p.setDefaultTimeout(25000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const url =
    (process.env.TEST_WEB_ORIGIN || "http://localhost:3000") + "/live";
  await p.goto(url, { waitUntil: "networkidle" });
  await fillIntake(p);
  // Stub just one permission refusal. Continue with the selected camera and inference fixture.
  await p.evaluate(() => {
    const media = navigator.mediaDevices;
    const original = media.getUserMedia;
    media.getUserMedia = async () => {
      media.getUserMedia = original;
      throw new DOMException("Permission denied", "NotAllowedError");
    };
  });
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("Enable Camera");
  await p
    .getByRole("alert")
    .filter({ hasText: /allow camera/i })
    .waitFor();

  await p.route("**/pose.task", (route) =>
    route.fulfill({ status: 404, body: "" }),
  );
  await click("Retry camera and model");
  await p.getByRole("alert").filter({ hasText: /WASM/ }).waitFor();
  await p.unroute("**/pose.task");
  await click("Retry camera and model");
  await p.waitForFunction(() =>
    document
      .querySelector(".feedline b")
      .textContent.match(/DEGRADED|TRACKING/),
  );
  for (const [width, height] of [
    [1280, 780],
    [390, 840],
    [844, 390],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForFunction(() => {
      const v = document.querySelector("video"),
        c = document.querySelector(".framebox canvas"),
        rect = c.getBoundingClientRect();
      return (
        v.videoWidth === c.width &&
        Math.abs(rect.width / rect.height - v.videoWidth / v.videoHeight) <
          0.005 &&
        Math.abs(rect.width - v.getBoundingClientRect().width) < 1 &&
        rect.width <= document.querySelector(".camera-stage").clientWidth + 1
      );
    });
  }
  await click("Camera settings");
  await click("Mirror");
  await click("Camera settings");
  await click("Fullscreen");
  await p.waitForFunction(() => !!document.fullscreenElement);
  await click("Exit fullscreen");
  await click("Focus mode");
  await click("Show panel");
  await click("Movement");
  await p.getByText(/Research preview/).click();
  await p
    .locator(".research strong")
    .filter({ hasText: /Squat pattern|No consistent match/ })
    .waitFor();
  await click("Joints");
  await p.getByLabel("Inspect joint").selectOption("26");
  await click("Freeze for replay");
  await click("Resume live diagram");
  await click("Flip · Switch camera");
  await p.waitForFunction(() =>
    document
      .querySelector(".feedline b")
      .textContent.match(/DEGRADED|TRACKING/),
  );
  await click("Stop camera");
  assert.equal(await p.locator("video").evaluate((v) => v.srcObject), null);
  assert.deepEqual(errors, []);
  console.log(
    "Permission denial, missing asset recovery, aspect fit, rotation, mirroring, fullscreen, joint replay, device restart and cleanup passed",
  );
} finally {
  await b.close();
}
