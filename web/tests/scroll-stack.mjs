import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  for (const [width, reducedMotion] of [
    [1360, "no-preference"],
    [390, "no-preference"],
    [375, "reduce"],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      reducedMotion,
    });
    await page.addInitScript(() => (localStorage.theme = "dark"));
    await page.goto("http://localhost:3000/", { waitUntil: "networkidle" });
    const cards = page.locator("#how .workflow-link");
    assert.equal(await cards.count(), 3);
    const urls = await cards.evaluateAll((nodes) =>
      nodes.map((n) => n.pathname),
    );
    assert.deepEqual(urls, [
      "/camera-setup",
      "/pose-estimation",
      "/methodology",
    ]);
    if (width === 1360)
      for (const url of urls)
        assert((await page.request.get("http://localhost:3000" + url)).ok());
    await cards.last().evaluate((el) =>
      window.scrollBy({
        top: el.getBoundingClientRect().top - 180,
        behavior: "instant",
      }),
    );
    await page.waitForFunction(
      () =>
        document.querySelector(".scroll-stack-card").getBoundingClientRect()
          .top < 140,
    );
    if (reducedMotion !== "reduce")
      await page.waitForFunction(
        () =>
          document
            .querySelector(".scroll-stack-card")
            .style.transform.includes("scale"),
        undefined,
        { timeout: 4000 },
      );
    const box = await cards.evaluateAll((nodes) =>
      nodes.map((n) => n.getBoundingClientRect().toJSON()),
    );
    assert(box[0].top < box[1].top && box[1].top < box[2].top);
    if (reducedMotion === "reduce") {
      assert(box[0].bottom <= box[1].top);
      assert.equal(await page.locator(".scan-beam").count(), 0);
      assert.equal(
        await page.locator(".walk-photo img[src*='guide']").count(),
        2,
      );
    } else {
      assert(box[0].top >= 70 && box[1].bottom > box[2].top);
      assert(box[0].width < box[2].width);
    }
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    console.log(width, reducedMotion, "passed");
    await page.close();
  }
} finally {
  await browser.close();
}
