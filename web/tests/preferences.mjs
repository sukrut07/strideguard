import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(8000);
  const base = "http://localhost:3000";
  await p.goto(base + "/workspace#Settings");
  await p.getByLabel("Mirror live preview").uncheck();
  await p.getByLabel("Hide background pattern").check();
  await p.getByLabel("Opening live panel").selectOption("Movement");
  await p.getByLabel("Camera overlay").selectOption("Angles");
  await p.getByLabel("Playback speed").selectOption("0.5");
  await p.getByLabel("Default chart").selectOption("Hip position");
  await p.reload();
  assert(await p.getByLabel("Hide background pattern").isChecked());
  for (const width of [320, 390, 1024, 1470]) {
    await p.setViewportSize({ width, height: 800 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      String(width),
    );
  }
  await p.goto(base + "/live");
  await p
    .locator(".tabstrip button[aria-pressed=true]")
    .filter({ hasText: "Movement" })
    .waitFor();
  assert.equal(await p.getByLabel("Display mode").inputValue(), "Angles");
  assert.equal(
    await p
      .getByRole("button", { name: "Mirror", exact: true })
      .getAttribute("aria-pressed"),
    "false",
  );
  await p.goto(base + "/workspace");
  await p.getByText("View MediaPipe results").click();
  await p.waitForFunction(
    () => document.querySelector("video")?.playbackRate === 0.5,
  );
  assert.equal(
    await p.getByRole("combobox", { name: /Signal/ }).inputValue(),
    "Hip position",
  );
  console.log("Preferences passed");
} finally {
  await browser.close();
}
