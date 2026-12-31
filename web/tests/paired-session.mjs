import { chromium } from "playwright";
import assert from "node:assert/strict";
import {fillIntake} from "./live-intake.mjs";
import { workspaceSession } from "./workspace-session.mjs";
const base = process.env.TEST_WEB_ORIGIN || "http://localhost:3000";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const apiPort = Number(process.env.PAIR_API_PORT || 8108);
const browser = await chromium.launch({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
try {
  const p = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.name));
  await workspaceSession(p);
  let invite;
  async function forward(r) {
    const path = new URL(r.request().url()).pathname.slice(4);
    const response = await r.fetch({
      url: "http://127.0.0.1:" + apiPort + path,
    });
    if (path === "/camera/start") invite = await response.json();
    if (!response.ok()) console.log(path, response.status());
    await r.fulfill({ response });
  }
  await p.route("**/api/**", forward);
  await p.reload();
  const click = async (name, page = p) =>
    page.getByRole("button", { name }).first().click();
  const fill = (name, value) =>
    p
      .locator('[name="' + name + '"]')
      .first()
      .fill(value);
  const live=!!process.env.PAIR_LIVE;
  const host=live?".desk":".sg-studio";
  const video=live?".camera-stage video":".sg-feed video";
  if(live){
    await p.goto(base+"/workspace#Live-Detection");
    await fillIntake(p,true);
    await p.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error("Host must not open a local camera")}})
    await click("Use phone camera");
  } else {
  await p.getByText("Run new assessment", { exact: true }).waitFor();
  await p.waitForTimeout(950);
  await p.screenshot({ path: "/tmp/clinical.png" });
  await click("Switch workspace");
  await p.screenshot({ path: "/tmp/roles.png" });
  await click("Personal movement");
  await p.screenshot({ path: "/tmp/personal.png" });
  await click("Start movement check");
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
  }
  const cycles = Number(process.env.PAIR_CYCLES || 1);
  const cdp = await p.context().newCDPSession(p);
  await cdp.send("Performance.enable");
  async function snapshot() {
    await cdp.send("HeapProfiler.collectGarbage");
    return Object.fromEntries(
      (await cdp.send("Performance.getMetrics")).metrics
        .filter((m) =>
          ["JSHeapUsedSize", "Nodes", "JSEventListeners"].includes(m.name),
        )
        .map((m) => [m.name, m.value]),
    );
  }
  console.log("Before", await snapshot());
  for (let cycle = 0; cycle < cycles; cycle++) {
    if (live) {
      const usePhone = p.getByRole("button", {
        name: "Use phone camera",
        exact: true,
      });
      if (await usePhone.isVisible()) await usePhone.click();
    }
    await click("Connect phone camera");
    await p.getByText(/Scan with the phone/).waitFor();
    await p.locator(host+" svg[width='196']").waitFor();
    const phone = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    phone.setDefaultTimeout(20000);
    phone.on("pageerror", (e) => errors.push(e.name));
    await phone.addInitScript(() => {
      window.tracks = [];
      const get = navigator.mediaDevices.getUserMedia.bind(
        navigator.mediaDevices,
      );
      navigator.mediaDevices.getUserMedia = async (options) => {
        if (options.audio !== false) throw Error("Unexpected audio");
        const stream = await get(options);
        window.tracks.push(...stream.getTracks());
        return stream;
      };
    });
    await phone.route("**/api/**", forward);
    await phone.goto(base + "/companion#" + invite.id + "." + invite.secret);
    await click("Approve pairing", phone);
    await p.getByText(/Check both screens/).waitFor();
    assert(
      (await phone.locator(".panel strong").innerText()) ===
        (await p.locator(host+" .panel strong").innerText()),
      "Codes differ",
    );
    await click("Codes match");
    await click("Allow video", phone);
    await p.waitForFunction(
      selector => document.querySelector(selector)?.videoWidth > 0,
      video,
      { timeout: 20000 },
    );
    await p
      .locator("[data-connection]")
      .filter({ hasText: /[0-9]+ kbps/ })
      .waitFor();
    console.log(cycle + 1, await p.locator("[data-connection]").innerText());
    if (cycle === 0) {
      await click("Flip camera", phone);
      await click("Resume observation");
      await p.waitForFunction(
        selector => document.querySelector(selector)?.videoWidth > 0,video,
      );
      assert(
        await phone.evaluate(
          () => tracks.length === 2 && tracks[0].readyState === "ended",
        ),
      );
    }
    if(live)await p.locator("[data-runtime]").waitFor();
    if (cycle % 2 === 0) {
      await click(live?"Stop camera":"Disconnect");
      await phone
        .getByText(/expired or disconnected|Connection failed/)
        .waitFor();
    } else {
      await click("Disconnect", phone);
      await p.getByText(/expired or disconnected|Connection failed/).waitFor();
    }
    await phone.waitForFunction(() =>
      tracks.every((t) => t.readyState === "ended"),
    );
    assert(
      await phone.evaluate(
        () => !document.querySelector("video")?.srcObject?.active,
      ),
    );
    await phone.close();
    await p.waitForFunction(
      selector => !document.querySelector(selector)?.srcObject,video,
    );
  }
  assert.deepEqual(errors, []);
  console.log("After", await snapshot());
  if(live){
   const back = p.getByRole("button", { name: "Use this device", exact: true });
   if (await back.isVisible()) await back.click();
   await p.getByText("Enable Camera",{exact:true}).waitFor();
   console.log("Direct Live Detection pairing and cleanup passed");
  }else {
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
}
} finally {
  await browser.close();
}
