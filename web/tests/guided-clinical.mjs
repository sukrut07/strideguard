import { chromium } from "playwright";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { workspaceSession } from "./workspace-session.mjs";
const browser = await chromium.launch({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    ...(process.env.SYNTHETIC_POSE
      ? []
      : ["--use-file-for-fake-video-capture=" + resolve("../data/motion.y4m")]),
  ],
});
const p = await browser.newPage({ viewport: { width: 1366, height: 900 } });
try {
  p.setDefaultTimeout(14000);
  const api = process.env.SYNTHETIC_POSE
    ? "http://127.0.0.1:8119"
    : "http://127.0.0.1:8108";
  const label = "Demo-" + Date.now();
  const response = await p.request.post(api + "/patients", { data: { label } });
  assert(response.ok());
  await workspaceSession(p);
  await p.route("**/api/**", async (r) => {
    const path = new URL(r.request().url()).pathname.slice(4);
    const response = await r.fetch({ url: api + path });
    if (!response.ok()) console.log(path, response.status());
    await r.fulfill({ response });
  });
  await p.reload();
  const click = (name) => p.getByRole("button", { name }).first().click();
  await click("Run new assessment");
  await click(label);
  const fill = (k, v) => p.locator('[name="' + k + '"]').fill(v);
  await fill("age", "42");
  await fill("factors", "Side view, unchanged setup");
  await fill("restrictions", "Omit chair task");
  await fill("modified", "Knee bend only");
  await p.locator("[name=goal]").selectOption("lower");
  await p.locator("[name=clearance]").selectOption("proceed");
  await p.locator("input[value=chair]").check();
  for (const c of await p
    .locator(".sg-flow input[required][type=checkbox]")
    .all())
    await c.check();
  await click("Review plan");
  await p.getByText("MODIFIED PROTOCOL", { exact: true }).waitFor();
  await click("Confirm plan");
  await click("Start camera");
  await p
    .getByText("Full body visible", { exact: true })
    .waitFor({ timeout: 25000 });
  await p.screenshot({ path: "/tmp/sg-track.png" });
  await p
    .getByText("Movement summary", { exact: true })
    .waitFor({ timeout: 35000 });
  await p.getByText(/1 automatically confirmed/).waitFor();
  await click("Confirm and save report");
  await fill("notes", "Fictional review");
  await p.locator("[name=reviewed]").check();
  await click("Save review");
  await p.getByText("Review saved").waitFor();
  await p.screenshot({ path: "/tmp/sg-reviewed.png", fullPage: true });
  console.log("Guided clinical cycle, automatic completion and review passed");
} catch (e) {
  console.log((await p.locator("main").innerText()).slice(-900));
  throw e;
} finally {
  await browser.close();
}
