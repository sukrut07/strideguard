import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch();
try {
  for (const theme of ["dark", "light"]) {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    await page.addInitScript((t) => (localStorage.theme = t), theme);
    await page.goto("http://localhost:3000/#how", { waitUntil: "networkidle" });
    const cards = page.locator("#how .workflow-link");
    assert.equal(await cards.count(), 3);
    for (const card of await cards.all()) {
      await page.mouse.move(0, 0);
      for (const mode of ["rest", "hover", "focus"]) {
        if (mode === "hover") await card.hover();
        if (mode === "focus") {
          await page.mouse.move(0, 0);
          await card.focus();
        }
        const ratios = await card.evaluate((el) => {
          function luminance(rgb) {
            const [r, g, b] = rgb
              .match(/\d+/g)
              .map((n) => Number(n) / 255)
              .map((x) =>
                x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4,
              );
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
          }
          return [...el.querySelectorAll(".step-label,h3,p,.step-guide")].map(
            (node) => {
              const text = luminance(getComputedStyle(node).color);
              const bg = luminance(
                getComputedStyle(
                  node.matches(".step-guide")
                    ? node
                    : el.closest(".scroll-stack-card"),
                ).backgroundColor,
              );
              return (Math.max(text, bg) + 0.05) / (Math.min(text, bg) + 0.05);
            },
          );
        });
        assert.equal(ratios.length, 4);
        assert(Math.min(...ratios) >= 4.5, theme + " " + mode + " " + ratios);
        if (mode === "hover")
          console.log(
            theme,
            ratios.map((n) => n.toFixed(1)),
          );
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
}
