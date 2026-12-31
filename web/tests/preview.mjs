import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  for (const width of [390, 1366]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    const requests = [];
    page.on("request", (r) => {
      if (r.url().endsWith("stride-slow.mp4")) requests.push(r.url());
    });
    await page.goto("http://localhost:3000/", { waitUntil: "networkidle" });
    const video = page.locator(".stride-player video");
    const scroll = () =>
      video.evaluate((v) =>
        v.scrollIntoView({ block: "center", behavior: "instant" }),
      );
    const playback = (paused) =>
      page.waitForFunction(
        (value) =>
          document.querySelector(".stride-player video").paused === value,
        paused,
        { timeout: 6000 },
      );
    await playback(true);
    assert.equal(requests.length, 0);
    await scroll();
    await playback(false);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await playback(true);
    await scroll();
    await playback(false);
    await page.getByRole("button", { name: "Pause stride" }).click();
    await page
      .locator(".theme-toggle")
      .first()
      .evaluate((el) => el.click());
    await scroll();
    await page.waitForLoadState("networkidle");
    await playback(true);
    await page.getByRole("button", { name: "Play stride" }).click();
    await playback(false);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await playback(true);
    await page.close();
    console.log(
      width,
      "offscreen loading, playback, pause, theme and reduced motion passed",
    );
  }
} finally {
  await browser.close();
}
