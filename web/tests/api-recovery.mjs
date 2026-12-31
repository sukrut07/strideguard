import assert from "node:assert/strict";
import { chromium } from "playwright";
import { workspaceSession } from "./workspace-session.mjs";
const b = await chromium.launch();
try {
  const p = await b.newPage();
  p.setDefaultTimeout(21000);
  await workspaceSession(p);
  await p.route(
    "**/api/visits",
    (r) => r.fulfill({ status: 503, json: { detail: "Records unavailable" } }),
    { times: 1 },
  );
  await p.reload();
  await p.getByText("Records unavailable", { exact: false }).first().waitFor();
  await p.getByRole("button", { name: "Check again" }).click();
  await p.locator(".pulse-sync").waitFor();
  console.log("503 retry passed");
  await p.route(
    "**/api/visits",
    (r) => r.fulfill({ status: 401, json: { detail: "Session expired" } }),
    { times: 1 },
  );
  await p.getByRole("button", { name: "Refresh dashboard" }).click();
  await p.getByRole("button", { name: "Sign in", exact: true }).waitFor();
  assert.equal(await p.locator(".rail").count(), 0);
  console.log("401 cleared workspace");
  const q = await b.newPage();
  await workspaceSession(q);
  await q.route(
    "**/api/identity",
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 24000));
      await route.abort().catch(() => {});
    },
    { times: 1 },
  );
  await q.reload();
  await q
    .getByRole("button", { name: "Retry", exact: true })
    .waitFor({ timeout: 20000 });
  await q.getByRole("button", { name: "Retry", exact: true }).click();
  await q.locator(".rail").waitFor();
  console.log("Timeout retry passed");
  await q.route("**/api/identity", (r) =>
    r.fulfill({ status: 401, json: { detail: "Session expired" } }),
  );
  await q.reload();
  await q
    .getByRole("button", { name: "Sign in", exact: true })
    .waitFor({ timeout: 6000 });
  assert.equal(await q.locator(".rail").count(), 0);
  await q.reload();
  await q
    .getByRole("button", { name: "Sign in", exact: true })
    .waitFor({ timeout: 6000 });
  console.log("Expired identity cleared across reload");
} finally {
  await b.close();
}
