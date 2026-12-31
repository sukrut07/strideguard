import { chromium } from "playwright";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { fillIntake } from "./live-intake.mjs";
const origin = process.env.TEST_WEB_ORIGIN || "http://localhost:3000";
assert(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
const b = await chromium.launch({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    ...(process.env.SYNTHETIC_POSE
      ? []
      : ["--use-file-for-fake-video-capture=" + resolve("../data/motion.y4m")]),
  ],
});
try {
  const p = await b.newPage();
  p.setDefaultTimeout(24000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => p.getByRole("button", { name, exact: true });
  await p.goto(origin + "/workspace#Live-Detection");
  const age = p.getByLabel("Age today");
  await age.fill("0");
  await p.getByText("Guardian observations only").waitFor();
  assert.equal(await p.locator("video").count(), 0);
  await age.fill("72");
  await p.getByText(/For adults 65/).waitFor();
  await p.getByLabel("Fall and support review").selectOption("seated");
  assert.equal(await p.locator('option[value="Mobility review"]').count(), 0);
  await p.getByLabel("Fall and support review").selectOption("defer");
  assert.equal(await button("Continue to live session").count(), 0);
  await fillIntake(p);
  await p.locator(".live-plan summary").click();
  await p.getByRole("button", { name: /Knee bends/ }).click();
  await p.getByLabel("Seconds").fill("10");
  await p.getByLabel("Target reps").fill("3");
  await p.getByLabel(/Consent and supervision/).check();
  await button("Enable Camera").click();
  await button("Start timed action").click();
  await p.locator("#results").waitFor();
  await button("Stop camera").click();
  assert.match(await p.locator(".trial").innerText(), /[1-9] detected/);
  for (const [name, val] of Object.entries({
    distance: "8",
    duration: "10",
    steps: "14",
    walking:
      "Illustrative walk only. Distance, time and steps are fictional examples, separate from the knee test.",
    posture: "No separate posture test. A side view was used for knee bends.",
    symptoms: "Not available from the prerecorded clip.",
    next: "Discuss chair height and usual support with the treating professional before a repeat.",
    notes:
      "Demonstration only. The knee movements came from a prerecorded test clip. The separate walking example is fictional. No diagnosis or treatment recommendation.",
  }))
    await p.locator('#results [name="' + name + '"]').fill(val);
  await p.getByLabel("Walking data are fictional examples").check();
  async function preview() {
    const opened = p.waitForEvent("popup");
    await p.getByRole("button", { name: /Preview report/ }).click();
    const w = await opened;
    await w.locator("article").first().waitFor();
    await w.emulateMedia({ media: "print" });
    await w.waitForTimeout(350);
    const body = await w.locator("body").innerText();
    assert.match(body, /0.80 m\/s/);
    assert.match(body, /84.0/);
    assert.match(body, /DEMO-01/);
    assert.doesNotMatch(body, /MediaPipe|usable samples/);
    assert.match(body, /Always consult your doctor/);
    const sizes = await w
      .locator("article")
      .evaluateAll((list) => list.map((e) => e.offsetHeight));
    console.log(sizes.length, "sections, tallest", Math.max(...sizes));
    assert(sizes.length >= 30 && sizes.length <= 40);
    assert(Math.max(...sizes) < 1123);
    if (process.env.SAMPLE_PDF)
      await w.pdf({
        path: process.env.SAMPLE_PDF,
        format: "A4",
        preferCSSPageSize: true,
        printBackground: true,
      });
    await w.close();
    return body;
  }
  const first = await preview();
  p.once("dialog", (d) => d.accept());
  await button("Save to assessment history").click();
  await p.waitForURL(/#Report/);
  await p.reload();
  await p.getByText(/Original self-test copy/).waitFor();
  assert.equal(await preview(), first);
  assert.deepEqual(errors, []);
  console.log("Intake, camera, walking metrics, print and history passed");
} finally {
  await b.close();
}
