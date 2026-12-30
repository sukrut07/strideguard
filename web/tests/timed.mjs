import { fillIntake } from "./live-intake.mjs";
import { chromium } from "playwright";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const b = await chromium.launch({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--use-file-for-fake-video-capture=" + resolve("../data/motion.y4m"),
  ],
});
const p = await b.newPage();
p.setDefaultTimeout(20000);
p.on("pageerror", (e) => console.log(e.message));
try {
  await p.goto("http://localhost:3000/live");
  await fillIntake(p);
  const button = (name) => p.getByRole("button", { name });
  await p.locator(".live-plan summary").click();
  await button("Knee bends").click();
  await p.getByLabel("Seconds").fill("10");
  await p.getByLabel("Target reps").fill("1");
  await p.getByLabel(/Consent and supervision/).check();
  await button("Enable Camera").click();
  await button("Start timed action").click();
  await p.locator("#results").waitFor();
  await button("Stop camera").click();
  console.log(await p.locator("#results").innerText());
  assert.match(await p.locator("#results").innerText(), /[1-9] detected/);

  await p
    .getByLabel("Clinician observations")
    .fill(
      "Engineering test using TensorFlow.js pose_squats.mp4 via virtual camera. Illustrative session target only.",
    );
  await p.getByRole("button", { name: "Assistant", exact: true }).click();
  await p.locator("input[name=question]").fill("Explain my results");
  await button("Ask local AI").click();
  await p.getByText("Local guide · results", { exact: true }).waitFor();
  const ticks = await p
    .locator(".signal svg text")
    .evaluateAll((nodes) => nodes.map((el) => Number(el.getAttribute("x"))));
  assert.deepEqual(ticks, [12, 156, 300, 444, 588]);
  const popup = p.waitForEvent("popup");
  await button("Preview report").click();
  const copy = await popup;
  await copy.locator("article").first().waitFor();
  await copy.pdf({
    path: "../data/StrideGuard-session.pdf",
    format: "A4",
    printBackground: true,
  });
  await copy.close();
  await p.locator(".live-plan summary").scrollIntoViewIfNeeded();
  await p.getByLabel("Assessment mode").selectOption("CDC chair stand");
  assert.equal(await p.getByLabel("Seconds").inputValue(), "30");
  assert.ok(await p.getByLabel("Seconds").isDisabled());
  await p.getByLabel("Assessment mode").selectOption("Parkinson’s follow-up");
  await button("Right seated march").click();
} catch (e) {
  console.log((await p.locator("main").innerText()).slice(-700));
  throw e;
} finally {
  await b.close();
}
