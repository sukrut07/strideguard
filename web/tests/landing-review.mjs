import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  for (const width of [1420, 1024, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 880 } });
    await p.addInitScript(() => (localStorage.theme = "dark"));
    await p.goto("http://localhost:3000/", { waitUntil: "networkidle" });
    p.setDefaultTimeout(4500);
    const gallery = p.locator(".accordion-gallery");
    await gallery.scrollIntoViewIfNeeded();
    const panels = gallery.locator(".ag-panel");
    for (const i of [3, 1, 4, 2, 5, 6, 7]) {
      const target = panels.nth(i);
      if (width > 960) await target.hover();
      else await target.locator("button").click();
      await target.locator(".ag-answers").waitFor();
      await p.waitForTimeout(390);
      assert.equal(await target.getAttribute("data-open"), "true");
    }
    assert.equal(await gallery.locator("details").count(), 48);
    await p.selectOption("#condition-topic", "1");
    assert.match(await p.locator("#conditions .reminder").innerText(), /2.0 s/);
    await p.locator(".stride-player video").scrollIntoViewIfNeeded();
    await p.waitForFunction(
      () => document.querySelector("video").currentTime > 0,
    );
    console.log(
      width,
      await p.evaluate(() => [
        document.documentElement.scrollWidth,
        document.querySelector("header").offsetHeight,
      ]),
    );
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.close();
  }
} finally {
  await browser.close();
}
