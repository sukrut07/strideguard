import { chromium } from "playwright";
import assert from "node:assert/strict";
import { workspaceSession } from "./workspace-session.mjs";
const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(6000);
  await workspaceSession(p);
  const base = p.url().split("#")[0];
  await p.goto(base + "#Assessment-History");
  await p.getByText("No assessments yet", { exact: true }).waitFor();
  await p
    .locator(".motion-heading")
    .getByText("Clinical reports", { exact: true })
    .click();
  await p.getByText("No reviewed reports yet").waitFor();
  const width = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  await width();
  await p.setViewportSize({ width: 320, height: 720 });
  await width();
  await p.route("**/api/patients", (r) =>
    r.fulfill({ json: [{ id: "test", label: "Demo-1" }] }),
  );
  await p.route("**/api/visits", (r) =>
    r.fulfill({
      json: Array.from({ length: 10 }, (_, i) => ({
        id: String(i),
        patient: "test",
        created_at: new Date(Date.now() - i * 60000).toISOString(),
        reviewed: i < 9,
        status: "complete",
        interpretation: { assessment_type: i === 0 ? "Walk" : "Balance" },
      })),
    }),
  );
  await p.reload();
  const rows = p.locator(".report-index .visitrow");
  await rows.first().waitFor();
  await width();
  await p.locator(".report-index").getByText("Next", { exact: true }).click();
  assert.equal(await rows.count(), 1);
  await p.locator('select[aria-label="Assessment type"]').selectOption("Walk");
  assert.equal(await rows.count(), 1);
  await rows.first().click();
  await p.waitForURL("**#Report/test/0");
  await p.goto(base + "#Assessment-History");
  await p
    .locator('select[aria-label="Assessment status"]')
    .selectOption("complete");
  assert.equal(await rows.count(), 1);
  await width();
  console.log("Report directories passed");
} finally {
  await browser.close();
}
