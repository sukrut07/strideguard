import { chromium } from "playwright";
import assert from "node:assert/strict";
import { workspaceSession } from "./workspace-session.mjs";

const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await workspaceSession(p);
  await p.getByText("Add your first patient").waitFor();
  const created_at = new Date().toISOString();
  const visits = [
    {
      id: "v1",
      patient: "p1",
      status: "complete",
      created_at,
      reviewed: false,
    },
  ];
  await p.route("**/api/patients", (r) =>
    r.fulfill({ json: [{ id: "p1", label: "Example patient", created_at }] }),
  );
  await p.route("**/api/visits", (r) => r.fulfill({ json: visits }));
  await p.getByRole("button", { name: "Refresh dashboard" }).click();
  const counts = p.locator(".pulse-stats strong");
  await p.locator(".pulse-row.private-fields").first().waitFor();
  assert.deepEqual(await counts.allTextContents(), ["1", "1", "1", "0"]);
  visits[0].reviewed = true;
  visits[0].follow_up = "2030-01-01";
  for (const width of [1440, 1024, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 900 });
    await p.waitForTimeout(350);
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [
            ...document.querySelectorAll(
              ".pulse-grid,.pulse-stats,.pulse-head",
            ),
          ].every((e) => e.scrollWidth <= e.clientWidth + 1),
      ),
      String(width),
    );
    if (process.env.DASH_PREVIEW)
      await p.screenshot({ path: "/tmp/overview-" + width + ".png" });
  }
  await p.getByText(/2030/).first().waitFor({ timeout: 21000 });
  assert.deepEqual(await counts.allTextContents(), ["1", "1", "0", "1"]);
  await p.getByRole("button", { name: "Previous assessments" }).click();
  await p.waitForURL((url) => url.hash === "#Assessment-History");
  assert.deepEqual(errors, []);
  console.log(
    "Dashboard responsive layout, refresh, review, follow-up and history passed",
  );
} finally {
  await browser.close();
}
