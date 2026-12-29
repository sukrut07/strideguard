import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch();
try {
  for (const extensions of [false, true]) {
    const page = await browser.newPage({
      reducedMotion: "reduce",
      viewport: { width: extensions ? 390 : 1360, height: 900 },
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error" || /hydration mismatch/i.test(msg.text()))
        errors.push(msg.text());
    });
    if (extensions)
      await page.addInitScript(() => {
        const observer = new MutationObserver(() => {
          if (!document.body) return;
          document.documentElement.setAttribute("data-qb-installed", "true");
          document.documentElement.setAttribute(
            "suppresshydrationwarning",
            "true",
          );
          document.body.setAttribute("data-gr-ext-installed", "");
          document.body.setAttribute(
            "data-new-gr-c-s-check-loaded",
            "14.1356.0",
          );
          observer.disconnect();
        });
        observer.observe(document, { childList: true, subtree: true });
      });
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    await page.goto("http://localhost:3000/");
    await page.waitForFunction(
      () => !document.documentElement.classList.contains("light"),
      undefined,
      { timeout: 10000 },
    );
    if (extensions)
      assert(
        await page
          .locator("body")
          .evaluate((el) => el.hasAttribute("data-gr-ext-installed")),
      );
    await page.getByRole("button", { name: "Play walking cycle" }).click();
    await page.getByRole("button", { name: "Pause walking cycle" }).waitFor();
    assert.deepEqual(errors, []);
    assert(
      await page.evaluate(
        () =>
          getComputedStyle(document.body).backgroundImage.includes(
            "medical-lines.svg",
          ) && document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    console.log("Hydration and geometry checks passed", { extensions });
    await page.close();
  }
} finally {
  await browser.close();
}
