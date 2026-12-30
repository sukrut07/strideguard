import { chromium } from "playwright";
import assert from "node:assert/strict";
import { workspaceSession } from "./workspace-session.mjs";

const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(6000);
  await workspaceSession(p);
  const patients = p.url().split("#")[0] + "#Patients";
  await p.goto(patients);
  await p.getByText("No patients yet").waitFor();
  const checkWidth = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  await checkWidth();
  await p.setViewportSize({ width: 320, height: 720 });
  await checkWidth();
  await p.getByText("Register and start assessment").click();
  await p.waitForURL("**#Register-and-assess");
  const id = "10000000-0000-4000-8000-000000000001";
  await p.route("**/api/patients", (r) =>
    r.fulfill({ json: [{ id, label: "Test-101" }] }),
  );
  await p.route("**/api/visits", (r) =>
    r.fulfill({
      json: [{ patient: id, created_at: "2026-01-01", status: "complete" }],
    }),
  );
  await p.goto(patients);
  await p.reload();
  await p.getByText(/1 assessment · Last/).waitFor();
  await checkWidth();
  await p
    .getByRole("button", { name: "Start assessment for Test-101" })
    .click();
  await p.waitForURL("**#Guided/" + id);
  console.log("Patient directory passed");
} finally {
  await browser.close();
}
