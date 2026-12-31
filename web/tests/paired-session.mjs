import { chromium } from "playwright";
import assert from "node:assert/strict";
import { workspaceSession } from "./workspace-session.mjs";
const base = process.env.TEST_WEB_ORIGIN || "http://localhost:3000";
const browser = await chromium.launch({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
try {
  const p = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => console.log(e.message));
  await workspaceSession(p);
  let invite;
  async function forward(r) {
    const path = new URL(r.request().url()).pathname.slice(4);
    const response = await r.fetch({ url: "http://127.0.0.1:8108" + path });
    if (path === "/camera/start") invite = await response.json();
    if (!response.ok()) console.log(path, response.status());
    await r.fulfill({ response });
  }
  await p.route("**/api/**", forward);
  await p.reload();
  const click = async (name, page = p) =>
    page.getByRole("button", { name }).first().click();
  await p.getByText("Run new assessment", { exact: true }).waitFor();
  await p.waitForTimeout(950);
  await p.screenshot({ path: "/tmp/clinical.png" });
  await click("Switch workspace");
  await p.screenshot({ path: "/tmp/roles.png" });
  await click("Personal movement");
  await p.screenshot({ path: "/tmp/personal.png" });
  await click("Start movement check");
  const fill = (name, value) =>
    p
      .locator('[name="' + name + '"]')
      .first()
      .fill(value);
  await fill("age", "35");
  await fill("factors", "None");
  await fill("restrictions", "None");
  await p.locator("[name=clearance]").selectOption("proceed");
  for (const c of await p
    .locator(".sg-flow input[type=checkbox][required]")
    .all())
    await c.check();
  await click("Review plan");
  await click("Confirm plan");
  await p.getByLabel("Video source").selectOption("phone");
  await click("Connect phone camera");
  await p.getByText(/Scan with the phone/).waitFor();
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  phone.setDefaultTimeout(15000);
  await phone.route("**/api/**", forward);
  await phone.goto(base + "/companion#" + invite.id + "." + invite.secret);
  await click("Approve pairing", phone);
  await click("Codes match");
  await click("Allow video", phone);
  await p.waitForFunction(
    () => document.querySelector(".sg-feed video")?.videoWidth > 0,
    null,
    { timeout: 20000 },
  );
  await p.screenshot({ path: "/tmp/studio.png" });
  await click("Disconnect");
  await phone.getByText(/expired or disconnected/).waitFor();
  assert(
    await phone.evaluate(
      () => !document.querySelector("video")?.srcObject?.active,
    ),
  );
  await p.getByLabel("Video source").selectOption("manual");
  for (let i = 0; i < 3; i++) {
    await p.locator(".sg-studio textarea").fill("Observed");
    await click("Record observation");
  }
  await click("Confirm and save");
  await p.getByText("Delete session").waitFor();
  await p.setViewportSize({ width: 375, height: 800 });
  await p.screenshot({ path: "/tmp/summary.png" });
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await click("Switch workspace");
  await click("Parent or guardian");
  await p.screenshot({ path: "/tmp/guardian.png", fullPage: true });
  await click("Record an observation");
  await fill("age", "1");
  await fill("months", "3");
  await fill("factors", "Home");
  await fill("restrictions", "Walking");
  await fill("label", "Child A");
  for (const c of await p
    .locator(".sg-flow input[type=checkbox][required]")
    .all())
    await c.check();
  await click("Review plan");
  await click("Continue");
  assert.equal(await p.locator("video").count(), 0);
  await click("Switch workspace");
  await p.setViewportSize({ width: 820, height: 1120 });
  await click("Fitness professional");
  await p.getByText("Exercise and posture library").click();
  await p.screenshot({ path: "/tmp/trainer.png" });
  await click("Switch workspace");
  await click("Researcher");
  await p.locator("input[type=file]").setInputFiles({
    name: "fictional.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify([
        {
          participant: "A",
          recording: "A1",
          split: "test",
          group: "Side view",
          expected: "bend",
          observed: "bend",
        },
      ]),
    ),
  });
  await p.getByText(/1 \/ 1 correct/).waitFor();
  if (process.env.TEST_RESEARCH_SUMMARY) {
    const outgoing = p.waitForRequest((r) =>
      r.url().endsWith("/research/summary"),
    );
    await click("Send counts for summary");
    assert.deepEqual((await outgoing).postDataJSON(), {
      current: { total: 1, correct: 1, missing: 0 },
    });
    await p.getByText(/match percent.*100.*current.correct/).waitFor();
  }
  await p.screenshot({ path: "/tmp/research.png" });
  console.log("Guided role, WebRTC, manual report and child guard passed");
} finally {
  await browser.close();
}
