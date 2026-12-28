import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  await p.goto("http://localhost:3000/workspace", { waitUntil: "networkidle" });
  await p.getByText("View MediaPipe results").click();
  await p.getByText("Timestamped evidence").waitFor();
  await p.waitForFunction(
    () => document.querySelector("video")?.readyState >= 2,
  );
  await p.getByLabel("Playback speed").selectOption("0.5");
  assert.equal(await p.locator("video").evaluate((v) => v.playbackRate), 0.5);
  await p.getByText("Sample table").click();
  for (const view of [
    "Angles",
    "Left / right knee",
    "Hip position",
    "Mean visibility",
  ]) {
    await p.getByRole("combobox", { name: /Signal/ }).selectOption(view);
    const rows = p.locator(".samples tbody tr");
    await rows.nth(4).waitFor();
    assert((await rows.count()) > 1);
    const point = rows.nth(4).getByRole("button");
    const time = Number(await point.innerText());
    await point.click();
    await p.waitForFunction(
      (t) => Math.abs(document.querySelector("video").currentTime - t) < 0.001,
      time,
    );
  }
  await p.getByText("Fullscreen replay").click();
  await p.waitForFunction(() => !!document.fullscreenElement);
  await p.evaluate(() => document.exitFullscreen());
  await p.reload();
  await p.getByText("Timestamped evidence").waitFor();
  for (const width of [320, 390, 768, 1280]) {
    await p.setViewportSize({ width, height: 780 });
    await p.waitForTimeout(350);
    const dx = await p.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    assert(dx <= 1, "Overflow " + dx + "px at " + width);
  }
  assert.deepEqual(errors, []);
  console.log(
    "Recorded demo replay, signal selection, seek, speed, fullscreen, reload and responsive layout passed",
  );
} finally {
  await browser.close();
}
