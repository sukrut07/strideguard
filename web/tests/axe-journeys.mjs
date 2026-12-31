import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
import { workspaceSession } from "./workspace-session.mjs";
import { fillIntake } from "./live-intake.mjs";
const b = await chromium.launch();
const failures = [];
try {
  const base = process.env.TEST_WEB_ORIGIN || "http://localhost:3000";
  const ctx = await b.newContext({ reducedMotion: "reduce" });
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  async function audit(name) {
    await p.waitForTimeout(300);
    const res = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    for (const v of res.violations)
      failures.push([
        name,
        v.id,
        v.nodes.length,
        v.nodes.map((n) => n.target),
        v.nodes[0].failureSummary.slice(0, 220),
      ]);
    console.log(name, res.violations.length);
  }
  for (const name of ["login", "signup", "reset", "companion", "testing"]) {
    await p.goto(base + "/" + name, { waitUntil: "networkidle" });
    await audit(name);
  }
  await workspaceSession(p);
  const nav = (name) =>
    p.locator(".rail").getByRole("button", { name, exact: true }).click();
  await audit("dashboard");
  await p.keyboard.press("Control+k");
  const dialog = p.getByRole("dialog");
  await dialog.waitFor();
  await audit("command dialog");
  for (let i = 0; i < 12; i++) {
    await p.keyboard.press("Tab");
    if (!(await dialog.evaluate((d) => d.contains(document.activeElement))))
      failures.push(["dialog", "focus escaped", i]);
  }
  await p.keyboard.press("Escape");
  await nav("Settings");
  await audit("settings");
  await nav("Live Detection");
  await audit("intake");
  await fillIntake(p, true);
  for (const tab of ["Overview", "Joints", "Movement", "Quality", "Actions"]) {
    await p.locator(".tabstrip").getByText(tab, { exact: true }).click();
    await audit(tab);
  }
  await p.goto(base + "/profile", { waitUntil: "networkidle" });
  await audit("profile");
  console.log(JSON.stringify(failures));
  assert.equal(failures.length, 0);
} finally {
  await b.close();
}
