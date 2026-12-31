import { fillIntake } from "./live-intake.mjs";
import { workspaceSession } from "./workspace-session.mjs";
import { chromium } from "playwright";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const b = await chromium.launch({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    ...(process.env.SYNTHETIC_POSE
      ? []
      : ["--use-file-for-fake-video-capture=" + resolve("../data/motion.y4m")]),
  ],
});
try {
  const p = await b.newPage({ viewport: { width: 1470, height: 850 } });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await workspaceSession(p);
  const nav = (name) =>
    p.locator(".rail").getByRole("button", { name, exact: true }).click();
  await p.locator(".bars").waitFor();
  await p.locator(".zero-period").waitFor();
  assert.equal(await p.locator(".zero-period > div").count(), 7);
  await nav("Methodology");
  await p.locator(".method-flow").waitFor();
  assert.match(p.url(), /workspace#Methodology$/);
  await nav("Live Detection");
  await fillIntake(p, true);
  await p.locator(".rail").waitFor({ state: "hidden" });
  await p.getByRole("button", { name: "Phone & messages" }).click();
  assert.equal(
    await p.locator(".mobile-link a").getAttribute("href"),
    "sms:?body=" + encodeURIComponent(new URL(p.url()).origin + "/live"),
  );
  await p.getByRole("button", { name: "Close phone options" }).click();
  for (const width of [320, 390, 768, 1470]) {
    await p.setViewportSize({ width, height: 850 });
    await p.waitForTimeout(220);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      String(width),
    );
  }
  await p.getByRole("button", { name: "Switch camera" }).click();
  await p.getByText("Rear camera preferred").waitFor();
  await p.getByText("Enable Camera", { exact: true }).click();
  await p.waitForFunction(
    () => document.querySelector("video")?.readyState >= 2,
  );
  const track = await p
    .locator("video")
    .evaluateHandle((v) => v.srcObject.getVideoTracks()[0]);
  const screenButton = p.locator(".screen-toggle");
  for (const width of [1440, 1280, 1024]) {
    await p.setViewportSize({ width, height: 720 });
    await screenButton.click();
    await p.waitForFunction(
      () => document.fullscreenElement === document.querySelector(".desk"),
    );
    await p.waitForTimeout(180);
    const fits = await p.evaluate(() => {
      const rect = (selector) =>
        document.querySelector(selector).getBoundingClientRect();
      return (
        rect(".dock").bottom <= innerHeight + 1 &&
        rect(".monitor").right <= innerWidth + 1 &&
        rect(".camera-stage").height > 300 &&
        rect(".monitor").left >= rect(".feed").right
      );
    });
    assert(fits, "Fullscreen layout at " + width);
    if (width !== 1024) {
      await screenButton.click();
      await p.waitForFunction(() => !document.fullscreenElement);
    }
  }
  await p.getByRole("button", { name: "Focus mode" }).click();
  await p.locator(".monitor").waitFor({ state: "hidden" });
  await p.getByRole("button", { name: "Show panel" }).click();
  await screenButton.click();
  await p.waitForFunction(() => !document.fullscreenElement);
  await p.evaluate(() => {
    document.querySelector(".desk").requestFullscreen = () =>
      Promise.reject(new Error("Blocked"));
  });
  await screenButton.click();
  await p.locator(".expanded-desk").waitFor();
  await p.keyboard.press("Escape");
  await p.locator(".expanded-desk").waitFor({ state: "detached" });
  assert.equal(await track.evaluate((t) => t.readyState), "live");
  const sidebar = p.getByRole("button", { name: "Toggle sidebar" });
  for (const width of [1470, 1280, 1024]) {
    await p.setViewportSize({ width, height: width === 1280 ? 720 : 768 });
    for (const hidden of [false, true]) {
      await sidebar.click();
      assert.equal(await p.locator(".rail").isHidden(), hidden);
      assert(
        await p
          .locator(".dock")
          .evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight),
      );
    }
  }
  await p.locator(".studio-head").getByText("Ask AI Assistant").click();
  await p.locator("#assistant input").fill("How well am I being tracked?");
  await p.locator("#assistant form button").click();
  await p.locator('#assistant [role="log"] .question').waitFor();
  await p
    .locator(".tabstrip button[aria-pressed=true]")
    .filter({ hasText: "Assistant" })
    .waitFor();
  assert(
    await p
      .locator("video")
      .evaluate((v, t) => v.srcObject.getVideoTracks()[0] === t, track),
  );
  await p.getByText("Return to tracking").click();
  await sidebar.click();
  assert.equal(await track.evaluate((t) => t.readyState), "live");
  await nav("Settings");
  await p.locator(".pref-grid").waitFor();
  await p.waitForFunction((t) => t.readyState === "ended", track);
  await p.goBack();
  await p.locator(".live-intake").waitFor();
  assert.deepEqual(errors, []);
  console.log("Camera continuity, cleanup and history passed");
} finally {
  await b.close();
}
