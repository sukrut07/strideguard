import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const video = page.locator(".stride-player video");
  const chart = page.locator("#metrics .recharts-surface").first();
  await page.goto(process.env.TEST_WEB_ORIGIN || "http://localhost:3000", {
    waitUntil: "networkidle",
  });
  assert.equal(await video.getAttribute("src"), null);
  assert.equal(await chart.count(), 0);
  await page.locator("#metrics").scrollIntoViewIfNeeded();
  await chart.waitFor();
  await video.scrollIntoViewIfNeeded();
  await page.waitForFunction(
    () => document.querySelector(".stride-player video").currentTime > 0,
  );
  await page.locator(".hero").scrollIntoViewIfNeeded();
  await page.waitForFunction(
    () => document.querySelector(".stride-player video").paused,
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await video.scrollIntoViewIfNeeded();
  await page.waitForTimeout(350);
  assert(await video.evaluate((player) => player.paused));
  console.log("Deferred chart, video playback and reduced motion passed");
} finally {
  await browser.close();
}
