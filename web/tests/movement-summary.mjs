import { chromium } from "playwright";
import assert from "node:assert/strict";
import { workspaceSession } from "./workspace-session.mjs";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.setDefaultTimeout(6000);
  await workspaceSession(page);
  await page.goto(page.url().split("#")[0] + "#Movement-Analysis");
  await page.locator(".motion-grid strong").waitFor();
  assert.equal(await page.locator(".motion-day").count(), 7);
  await page.setViewportSize({ width: 320, height: 720 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.route("**/api/visits", (r) =>
    r.fulfill({
      json: [true, false, true].map((reviewed, i) => ({
        id: String(i),
        patient: "example",
        status: "complete",
        reviewed,
        created_at: new Date(i === 2 ? 0 : Date.now()).toISOString(),
      })),
    }),
  );
  await page.reload();
  await page.getByText("1 / 2", { exact: true }).waitFor();
  assert.equal(await page.locator(".motion-day b").innerText(), "2");
  await page.locator(".motion-heading button").click();
  await page.waitForURL("**#New-Assessment");
  console.log("Movement summary passed");
} finally {
  await browser.close();
}
