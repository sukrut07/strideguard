import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright";
const sizes = [
  [320, 568],
  [360, 800],
  [390, 844],
  [412, 915],
  [768, 1024],
  [1024, 768],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
];
const dir = process.env.QA_SCREENSHOTS;
const baseline = process.env.QA_BASELINE;
if (baseline && dir) assert.notEqual(baseline, dir);
if (dir) await mkdir(dir, { recursive: true });
const failures = [];
for (const engine of [chromium, webkit, firefox]) {
  if (process.env.ENGINE && engine.name() !== process.env.ENGINE) continue;
  const browser = await engine.launch();
  console.log(engine.name(), browser.version());
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.on("pageerror", (e) =>
      failures.push([
        engine.name(),
        new URL(page.url()).pathname,
        e.name,
        e.message.slice(0, 100),
      ]),
    );
    await page.route("**/auth/v1/**", (r) =>
      r.fulfill({ status: 401, json: {} }),
    );
    await page.route("**/api/**", (r) => r.fulfill({ status: 401, json: {} }));
    for (const path of [
      "",
      "documentation",
      "login",
      "signup",
      "reset",
      "profile",
      "workspace",
      "companion",
      "testing",
    ]) {
      await page.goto(
        (process.env.TEST_WEB_ORIGIN || "http://localhost:3000") + "/" + path,
        { waitUntil: "networkidle" },
      );
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(120);
        const check = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - innerWidth,
          images: [...document.images]
            .filter((im) => im.currentSrc && im.complete && !im.naturalWidth)
            .map((im) => new URL(im.currentSrc).pathname),
          text: document.body.innerText.length,
        }));
        if (check.overflow > 1 || check.images.length || !check.text)
          failures.push([engine.name(), path, width, check]);
        if ((dir || baseline) && [320, 1440].includes(width)) {
          const file =
            engine.name() + "-" + (path || "home") + "-" + width + ".png";
          const png = await page.screenshot({
            animations: "disabled",
            path: dir ? dir + "/" + file : undefined,
          });
          if (baseline && !png.equals(await readFile(baseline + "/" + file)))
            failures.push([file, "Screenshot differs from baseline"]);
        }
      }
      console.log(path || "home", sizes.length, failures.length);
    }
  } finally {
    await browser.close();
  }
}
console.log(JSON.stringify(failures.slice(0, 40)));
assert.deepEqual(failures, []);
