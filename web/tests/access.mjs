import { workspaceSession } from "./workspace-session.mjs";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
const b = await chromium.launch();
const issues = [];
try {
  const ctx = await b.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await workspaceSession(page);
  page.on("pageerror", (e) => issues.push(e.message.slice(0, 160)));
  page.on("response", (res) => {
    if (res.status() >= 400)
      issues.push(res.status() + " " + res.url().slice(0, 90));
  });
  for (const path of ["/", "/documentation", "/live", "/workspace"]) {
    await page.goto((process.env.TEST_WEB_ORIGIN || "http://localhost:3000") + path, {
      waitUntil: "networkidle",
    });
    for (const width of [320, 375, 390, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 850 });
      await page.waitForTimeout(130);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      if (overflow > 1)
        issues.push([
          path,
          width,
          overflow,
          await page.evaluate(() =>
            Array.from(document.querySelectorAll("body *"))
              .filter((el) => el.getBoundingClientRect().right > innerWidth + 5)
              .slice(0, 4)
              .map((el) => el.tagName + "." + el.className),
          ),
        ]);
    }
    await page.setViewportSize({ width: 1360, height: 870 });
    await page.screenshot({
      path: "/tmp/sg-" + (path.slice(1) || "home") + ".png",
    });
    for (const theme of ["dark", "light"]) {
      await page.evaluate(
        (t) =>
          document.documentElement.classList.toggle("light", t === "light"),
        theme,
      );
      const result = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      for (const v of result.violations)
        issues.push([
          path,
          theme,
          v.id,
          v.nodes.slice(0, 3).map((n) => n.target),
          v.nodes[0].failureSummary.slice(0, 180),
        ]);
    }
  }
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").getByText("Settings", { exact: true }).click();
  await page.getByLabel("Reduce motion").check();
  await page.reload();
  await page.getByLabel("Reduce motion").waitFor();
  assert(await page.getByLabel("Reduce motion").isChecked());
  await page.goBack();
  await page.getByRole("heading", { name: "Dashboard", exact: true }).waitFor();
  await page.goForward();
  await page.getByLabel("Reduce motion").waitFor();
  console.log(JSON.stringify(issues).slice(0, 4500));
  assert.equal(issues.length, 0);
} finally {
  await b.close();
}
