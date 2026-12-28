import { chromium } from "playwright";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--use-file-for-fake-video-capture=" + resolve("../data/test.y4m"),
  ],
});
const page = await browser.newPage();
page.setDefaultTimeout(18000);
page.on("pageerror", (e) => console.log("error", e.message));
page.on("console", (e) => {
  if (e.type() === "error") console.log(e.text().slice(0, 180));
});
const click = (name) => page.getByText(name, { exact: true }).first().click();
try {
  await page.goto("http://localhost:3000");
  await page.screenshot({ path: "/tmp/stride-home.png" });
  await click("Open workspace");
  await page
    .getByLabel("Local access token")
    .fill(process.env.LOCAL_DEMO_TOKEN);
  await click("Sign in");
  await click("Register patient");
  await page.getByLabel("Patient code").fill("TEST-" + Date.now());
  await click("Save patient");
  await click("New assessment");
  await page.getByRole("checkbox").check();
  await click("Choose assessment");
  await click("Set up TUG");
  if (process.env.TEST_CAMERA) {
    await click("Enable camera");
    await page.getByText("Full body visible").waitFor();
    console.log("Live landmark check passed");
    await click("Record and cue");
    await page.waitForTimeout(3400);
    await click("Stop recording");
    await page.getByText("Use playback position").waitFor();
    await page.waitForFunction(
      () => document.querySelector("video")?.readyState >= 2,
    );
    console.log("Recorded preview decoded");
  }
  await page
    .locator("input[type=file]")
    .setInputFiles("../data/pose_squats.mp4");
  await page.getByLabel("Go timestamp", { exact: false }).fill("1");
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await click("Analyse recording");
  await page.getByText(/Measurement unavailable/).waitFor();
  await page.getByText(/Landmark visibility/).waitFor();
  await click("Next frame");
  await page.getByText(/Sample 2 /).waitFor();
  await page
    .getByLabel("Clinician observations")
    .fill("TEST • repeat with correct setup");
  await click("Save review");
  await page.getByText("Review saved").waitFor();
  assert.ok(
    (await page.pdf({ path: "/tmp/stride-report.pdf" })).length > 10000,
  );
  await click("Patient history");
  page.once("dialog", (d) => d.accept());
  await click("Delete patient and recordings");
  await page.getByText("Patient directory").waitFor();
  await click("Sign out");
  await page.getByText("Sign in").waitFor();
  console.log(
    "Upload, rejection, evidence, notes, PDF, deletion and sign-out passed",
  );
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(-850));
  throw e;
} finally {
  await browser.close();
}
