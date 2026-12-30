import { fillIntake } from "./live-intake.mjs";
import { workspaceSession } from "./workspace-session.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  const p = await browser.newPage();
  const base = process.env.TEST_WEB_ORIGIN || "http://localhost:3000";
  await workspaceSession(p);
  p.setDefaultTimeout(8000);

  await p.goto(base + "/workspace#Settings");
  await p.getByLabel("Mirror live preview").uncheck();
  await p.getByLabel("Hide background pattern").check();
  await p.getByLabel("Opening live panel").selectOption("Movement");
  await p.getByLabel("Camera overlay").selectOption("Angles");
  await p.getByLabel("Playback speed").selectOption("0.5");
  await p.getByLabel("Default chart").selectOption("Hip position");
  await p.reload();
  assert(await p.getByLabel("Hide background pattern").isChecked());
  for (const width of [320, 390, 1024, 1470]) {
    await p.setViewportSize({ width, height: 800 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      String(width),
    );
  }
  await p.goto(base + "/live");
  await fillIntake(p, true);
  await p
    .locator(".tabstrip button[aria-pressed=true]")
    .filter({ hasText: "Movement" })
    .waitFor();
  await p.getByRole("button", { name: "Camera settings" }).click();
  assert.equal(await p.getByLabel("Display mode").inputValue(), "Angles");
  assert.equal(
    await p
      .getByRole("button", { name: "Mirror", exact: true })
      .getAttribute("aria-pressed"),
    "false",
  );
  const patient = {
    id: "sample",
    label: "SG-Example",
    history: "",
    created_at: new Date().toISOString(),
  };
  const visit = {
    id: "example",
    patient: patient.id,
    status: "complete",
    created_at: patient.created_at,
    notes: "Open test replay",
    reviewed: false,
    result: { metrics: {}, frames: [{ t: 0 }, { t: 1 }] },
  };
  await p.route("**/api/patients", (r) => r.fulfill({ json: [patient] }));
  await p.route("**/api/visits", (r) => r.fulfill({ json: [visit] }));
  await p.route("**/api/visits/example", (r) => r.fulfill({ json: visit }));
  await p.route("**/api/visits/example/video", (r) =>
    r.fulfill({ path: "public/guide/stride.mp4", contentType: "video/mp4" }),
  );
  await p.goto(base + "/workspace");
  await p.getByText("Open test replay").click();
  await p.waitForFunction(
    () => document.querySelector("video")?.playbackRate === 0.5,
  );
  assert.equal(
    await p.getByRole("combobox", { name: /Signal/ }).inputValue(),
    "Hip position",
  );
  console.log("Preferences passed");
} finally {
  await browser.close();
}
