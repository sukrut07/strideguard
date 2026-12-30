import { chromium } from "playwright";
import assert from "node:assert/strict";
import { workspaceSession } from "./workspace-session.mjs";

const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(6000);
  await workspaceSession(p);
  const button = (name) => p.getByRole("button", { name, exact: true });
  await button("Run new assessment").click();
  await p.setViewportSize({ width: 320, height: 720 });
  await button("Assessment logs (0)").waitFor();
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await button("Assessment logs (0)").click();
  await p.waitForURL("**#Assessment-History");
  await p
    .locator(".records")
    .getByRole("button", { name: "New assessment", exact: true })
    .click();
  await button("Start new assessment").click();
  let patient;
  await p.route("**/api/patients", (r) => {
    if (r.request().method() === "POST") {
      patient = {
        ...r.request().postDataJSON(),
        id: "10000000-0000-4000-8000-000000000001",
        created_at: new Date().toISOString(),
      };
      return r.fulfill({ json: patient });
    }
    return r.fulfill({ json: patient ? [patient] : [] });
  });
  const field = (name) => p.locator('[name="' + name + '"]:visible').first();
  for (const [name, value] of Object.entries({
    age: "72",
    height: "170",
    weight: "68",
    measured_on: "2026-01-01",
  }))
    await field(name).fill(value);
  for (let i = 0; i < 3; i++) await button("Continue").click();
  await field("assessment_consent").check();
  await field("supervised").check();
  await button("Save patient").click();
  await p.waitForURL("**#Guided/**");
  await p
    .getByText(/Review plan/)
    .first()
    .waitFor();
  await p.goto(p.url().split("#")[0] + "#New-Assessment");
  await p
    .getByRole("button", { name: /Start assessment/ })
    .first()
    .click();
  await p.waitForURL("**#Guided/" + patient.id);
  console.log("Assessment entry and logs passed");
} finally {
  await browser.close();
}
