import { fillIntake } from "./live-intake.mjs";
import { chromium } from "playwright";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import assert from "node:assert/strict";
import model from "../src/components/pose/exercise.json" with { type: "json" };
const browser = await chromium.launch({
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    "--use-file-for-fake-video-capture=" + resolve("../data/pose.y4m"),
  ],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const source = stripTypeScriptTypes(
    readFileSync("src/components/pose/network.ts", "utf8"),
  );
  const rows = readFileSync("../data/training/test-angles.csv", "utf8")
    .trim()
    .split("\n")
    .map((s) => s.split(",").map(Number));
  const diff = await page.evaluate(
    async ({ source, model, rows }) => {
      const { predictor } = await import(
        URL.createObjectURL(new Blob([source], { type: "text/javascript" }))
      );
      const step = predictor(model);
      return Math.max(...rows.map((r) => Math.abs(step(r.slice(0, 5)) - r[5])));
    },
    { source, model, rows },
  );
  console.log("Chromium max error", diff);
  assert(diff < 1e-9);
  await page.goto((process.env.BASE_URL || "http://localhost:3000") + "/live", {
    waitUntil: "networkidle",
  });
  await fillIntake(page);
  await page.getByRole("button", { name: "Enable Camera" }).click();
  await page.waitForFunction(() =>
    /TRACKING|DEGRADED/.test(
      document.querySelector(".feedline b")?.textContent,
    ),
  );
  await page.getByText("Movement", { exact: true }).first().click();
  await page.locator(".research summary").click();
  await page.locator(".research strong").waitFor();
  console.log(await page.locator(".research strong").innerText());
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
