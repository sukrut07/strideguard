import { fillIntake } from "./live-intake.mjs";
import { chromium } from "playwright";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--use-file-for-fake-video-capture=" + resolve("../data/motion.y4m"),
  ],
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(25000);
  await page.goto("http://localhost:3000/workspace");
  await page.getByText("Live Detection", { exact: true }).click();
  await fillIntake(page);
  await page.getByText("Enable Camera").click();
  await page.getByText("Full body visible", { exact: true }).waitFor();
  await page.waitForFunction(() => document.body.innerText.includes("°"));
  await page.getByRole("button", { name: "Assistant", exact: true }).click();
  const ask = async (question, expected) => {
    await page.locator("input[name=question]").fill(question);
    await page.getByText("Ask local AI").click();
    await page.getByText(expected, { exact: true }).waitFor();
    console.log(question, expected);
  };
  await ask("How well am I being tracked?", "qwen2.5:0.5b · tracking");
  await ask("What are my knee angles?", "qwen2.5:0.5b · angles");
  console.log((await page.locator("main").innerText()).slice(-430));
  await ask("Am I at risk of falling?", "Local guide · unsupported");
  await ask("How do I start TUG?", "Local guide · protocol");
  await ask("Is video saved?", "Local guide · privacy");
  await ask("Why is nobody detected?", "Local guide · framing");
  await page.getByText("Stop camera").click();
  await page.getByText("Enable Camera").waitFor();
  assert.equal(await page.locator("video").evaluate((v) => v.srcObject), null);
} finally {
  await browser.close();
}
