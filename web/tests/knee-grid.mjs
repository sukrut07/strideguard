import { fillIntake } from "./live-intake.mjs";
import { chromium } from "playwright";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--use-file-for-fake-video-capture=" + resolve("../data/motion.y4m"),
  ],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1470, height: 850 },
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => (localStorage.theme = "dark"));
  const grid = page.locator(".knee-grid");
  async function check() {
    await grid.locator(".recharts-area-curve").nth(1).waitFor();
    const initial = await grid.locator("strong").allTextContents();
    await page.waitForFunction(
      (old) =>
        Array.from(document.querySelectorAll(".knee-grid strong")).some(
          (e, i) => e.textContent !== old[i] && e.textContent.includes("°"),
        ),
      initial,
    );
    console.log(initial, await grid.locator("strong").allTextContents());
  }
  await page.goto("http://localhost:3000/live");
  await fillIntake(page);
  await page.getByRole("button", { name: "Movement", exact: true }).click();
  await page.getByText("Enable Camera", { exact: true }).click();
  await check();
  await page.getByText("Stop camera", { exact: true }).click();
  await grid.waitFor({ state: "detached" });
  await page.goto("http://localhost:3000/workspace", {
    waitUntil: "networkidle",
  });
  await page.getByText("View MediaPipe results").click();
  await grid.waitFor();
  await page.locator("video").evaluate((v) => v.play());
  await check();
  await page.locator("video").evaluate((v) => v.pause());
  await page.getByText("Sample table").click();
  for (const i of [0, 10, 22]) {
    const row = page.locator(".samples tbody tr").nth(i);
    await row.getByRole("button").click();
    await page
      .getByText("Sample " + (i + 1) + " /", { exact: false })
      .first()
      .waitFor();
    const expected = (await row.locator("td").allTextContents())
      .slice(1)
      .map((n) => (n === "—" ? n : n + "°"));
    assert.deepEqual(await grid.locator("strong").allTextContents(), expected);
  }
  await page.getByText("Sample table").click();
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 780 });
    await page.waitForTimeout(350);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "overflow " + width,
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
