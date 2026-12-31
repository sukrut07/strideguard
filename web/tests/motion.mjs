import { chromium } from "playwright";
import assert from "node:assert/strict";
import { posture } from "../src/app/motion-scene.ts";
for (const action of [0, 1, 2])
  for (let i = 0; i <= 250; i++) {
    for (const { hip, knee, ankle } of posture(action, i / 250).sides) {
      assert(Math.abs(hip.distanceTo(knee) - 0.443) < 1e-6);
      assert(Math.abs(ankle.distanceTo(knee) - 0.443) < 1e-6);
    }
  }
for (const webgl of [true, false]) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: [webgl ? "--enable-unsafe-swiftshader" : "--disable-webgl"],
  });
  try {
    const p = await browser.newPage({
      viewport: { width: webgl ? 1300 : 360, height: 860 },
    });
    p.setDefaultTimeout(7000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto("http://localhost:3000/#pose");
    const lab = p.locator(".motion-lab");
    const button = (name) => lab.getByRole("button", { name, exact: true });
    await lab.scrollIntoViewIfNeeded();
    await lab.getByText(webgl ? /WebGL/ : /2D fallback/).waitFor();
    const orbit = button("Auto rotate 360 degrees");
    await orbit.click();
    await button("Pause walking cycle").click();
    assert.equal(await orbit.getAttribute("aria-pressed"), "false");
    await button("Squat").click();
    await lab.getByRole("button", { name: /Bottom/ }).click();
    await lab.getByText(/Knee \d+°/).waitFor();
    await button("Front").click();
    await button("Chair rise").click();
    await button("0.5×").click();
    await button("Side").click();
    assert.equal(await lab.getByRole("slider").count(), 0);
    const knee = lab.locator("[data-joint]").last();
    const initial = await knee.textContent();
    await button("Play chair rise").click();
    await p.waitForFunction(
      (value) =>
        document.querySelector(".motion-view [data-joint]:last-of-type")
          ?.textContent !== value,
      initial,
    );
    assert.notEqual(await knee.textContent(), initial);
    await button("Pause chair rise").click();
    assert.deepEqual(errors, []);
    console.log(webgl ? "WebGL" : "Fallback", "passed");
  } finally {
    await browser.close();
  }
}
