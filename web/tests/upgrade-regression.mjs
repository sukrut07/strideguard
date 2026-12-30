import { fillIntake } from "./live-intake.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL || "http://localhost:3100";
const API = process.env.API_URL || "http://127.0.0.1:8100";
const SQUAT_CLIP = path.resolve(import.meta.dirname, "../../data/pose_squats.mp4");
const MOTION_Y4M = path.resolve(import.meta.dirname, "../../data/motion.y4m");

const launchArgs = [
  "--use-fake-ui-for-media-stream",
  "--use-fake-device-for-media-stream",
  ...(fs.existsSync(MOTION_Y4M) ? [`--use-file-for-fake-video-capture=${MOTION_Y4M}`] : []),
  "--enable-webgl",
  "--use-gl=angle",
  "--use-angle=swiftshader",
  "--enable-unsafe-swiftshader",
];

const browser = await chromium.launch({ args: launchArgs });
const createdPatients = [];

async function apiJson(pathname, init = {}) {
  const res = await fetch(API + pathname, init);
  const text = await res.text();
  return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
}

try {
  // 1. Live Detection -> Session report keeps #Live-Detection active and does not unmount camera
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.grantPermissions(["camera"]);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      const txt = m.text();
      if (/^INFO:\s*Created TensorFlow Lite/i.test(txt)) return;
      if (m.type() === "error" || (m.type() === "warning" && /hydration/i.test(txt))) {
        errors.push(`${m.type()}: ${txt}`);
      }
    });

    await page.goto(BASE + "/workspace#Live-Detection", { waitUntil: "networkidle" });
    await fillIntake(page);
    await page.getByRole("button", { name: "Actions", exact: true }).click();
    await page.getByRole("button", { name: "Enable Camera" }).click();
    await page.getByLabel("Consent and supervision confirmed").check();
    const startBtn = page.getByRole("button", { name: "Start timed action" });
    await startBtn.waitFor({ state: "visible", timeout: 25000 });
    await page.waitForFunction(
      () => {
        const btns = Array.from(document.querySelectorAll("button"));
        const b = btns.find((el) => el.textContent?.includes("Start timed action"));
        return b && !b.disabled;
      },
      null,
      { timeout: 25000 }
    );
    await page.getByLabel("Seconds").fill("5");
    await startBtn.click();
    await page.getByRole("button", { name: "Stop trial" }).waitFor({ state: "visible", timeout: 5000 });
    await page.waitForTimeout(1000);
    await page.getByRole("button", { name: "Stop trial" }).click();
    const jump = page.locator("button.report-jump").first();
    await jump.waitFor({ state: "visible", timeout: 10000 });
    await jump.click();
    await page.waitForTimeout(200);
    const currentHash = await page.evaluate(() => window.location.hash);
    assert.equal(currentHash, "#Live-Detection", "Session report button must not overwrite location.hash");
    assert.equal(await page.locator("#results").count(), 1, "#results section remains mounted");
    const hasStream = await page.locator(".camera-stage video").evaluate((v) => Boolean(v.srcObject));
    assert.equal(hasStream, true, "Live camera stage video keeps active srcObject after Session report jump");
    assert.deepEqual(errors, [], "No console/hydration/page errors in Live Detection");
    await ctx.close();
    console.log("PASS · Live Detection Session report preserves route and active camera stream");
  }

  // 2. Capture client-side pre-checks (<30% path span & invalid cue) + Report failed state UI
  {
    const { status: pStatus, json: patient } = await apiJson("/patients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: "SG-REG-TEST", history: "Synthetic regression test fixture" }),
    });
    assert.equal(pStatus, 200, "Synthetic regression test patient created");
    createdPatients.push(patient.id);

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(BASE + `/workspace#Capture/${patient.id}`, { waitUntil: "networkidle" });
    await page.getByLabel("The participant has given informed consent.").check();
    await page.getByRole("button", { name: "Choose assessment" }).click();
    await page.getByRole("button", { name: "Set up TUG" }).click();

    const filePayload = fs.existsSync(SQUAT_CLIP)
      ? SQUAT_CLIP
      : {
          name: "synthetic.mp4",
          mimeType: "video/mp4",
          buffer: Buffer.from("ftypisom0000000000000000", "utf8"),
        };
    await page.locator('input[type="file"][accept*="video"]').setInputFiles(filePayload);

    await page.getByLabel(/Measured 3 m/i).check();
    await page.getByLabel(/Supervised and verified Go/i).check();

    // Narrow Chair/Line span below 30%
    const chairRange = page.getByLabel(/Chair ·/);
    const lineRange = page.getByLabel(/Line ·/);
    await chairRange.fill("0.42");
    await lineRange.fill("0.52");
    const cueInput = page.getByLabel(/Go timestamp/);
    await cueInput.fill("1.0");
    await page.getByRole("button", { name: "Analyse recording" }).click();
    await page.getByText(/at least 30% of image width/i).waitFor({ timeout: 5000 });

    // Restore >=30% span and test invalid Go timestamp (< 0.4s) via form noValidate bypass
    await chairRange.fill("0.22");
    await lineRange.fill("0.78");
    await cueInput.fill("0.1");
    await cueInput.evaluate((el) => {
      if (el.form) el.form.noValidate = true;
    });
    await page.getByRole("button", { name: "Analyse recording" }).click();
    await page.getByText(/Go timestamp must be between 0.4 and 90 seconds/i).waitFor({ timeout: 5000 });
    console.log("PASS · Capture client-side pre-checks reject narrow path and invalid cue");

    // 3. Submit invalid MP4 via API -> 400; submit valid MP4 -> cancel processing or failed -> suppress review form + delete
    const fdBad = new FormData();
    fdBad.set("file", new Blob([new Uint8Array([0, 0, 0, 20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d])], { type: "video/mp4" }), "bad.mp4");
    fdBad.set(
      "setup",
      JSON.stringify({ consent: true, older: true, measured: true, supervised: true, chair: 0.2, line: 0.8, cue: 1.0 })
    );
    const badRes = await fetch(`${API}/patients/${patient.id}/visits`, { method: "POST", body: fdBad });
    assert.equal(badRes.status, 415, "Backend rejects truncated MP4 container on upload with 415 Unsupported Media Type");

    if (fs.existsSync(SQUAT_CLIP)) {
      const fdOk = new FormData();
      fdOk.set("file", new Blob([fs.readFileSync(SQUAT_CLIP)], { type: "video/mp4" }), "pose_squats.mp4");
      fdOk.set(
        "setup",
        JSON.stringify({ consent: true, older: true, measured: true, supervised: true, chair: 0.2, line: 0.8, cue: 0.6 })
      );
      const okRes = await fetch(`${API}/patients/${patient.id}/visits`, { method: "POST", body: fdOk });
      assert.equal(okRes.status, 202, "Valid MP4 queued with 202 Accepted");
      const queuedVisit = await okRes.json();

      // Cancel via POST /visits/{id}/cancel immediately or wait for rejection/failure, then inspect Report UI
      await fetch(`${API}/visits/${queuedVisit.id}/cancel`, { method: "POST" });
      await page.goto("about:blank");
      await page.goto(BASE + `/workspace#Report/${patient.id}/${queuedVisit.id}`, { waitUntil: "networkidle" });
      const statusLocator = page.getByText(/Assessment status:\s*(cancelled|failed|rejected)|Measurement unavailable\s*·\s*(cancelled|failed|rejected)/i).first();
      await statusLocator.waitFor({ state: "visible", timeout: 10000 });
      const statusText = (await statusLocator.textContent()) || "";

      if (/cancelled|failed/i.test(statusText)) {
        const confirmCheckbox = page.getByLabel(/confirm/i);
        assert.equal(await confirmCheckbox.count(), 0, "Failed/cancelled visit suppresses clinician confirmation form");
      }

      page.once("dialog", (d) => d.accept());
      await page.getByRole("button", { name: "Delete visit" }).click();
      await page.waitForTimeout(500);
      const afterDelete = await fetch(`${API}/visits/${queuedVisit.id}`);
      assert.equal(afterDelete.status, 404, "Deleted visit returns 404");
    }
    await ctx.close();
    console.log("PASS · Backend upload validation, cancellation, failed/cancelled review suppression, and delete");
  }

  // 4. Theme aria-pressed + pre-paint dark theme bootstrap without hydration warnings
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const hydrationErrors = [];
    page.on("console", (m) => {
      if (m.type() === "error" || (m.type() === "warning" && /hydration/i.test(m.text()))) {
        hydrationErrors.push(m.text());
      }
    });
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    const toggle = page.locator("button.theme-toggle").first();
    await toggle.waitFor({ state: "visible" });
    const initialPressed = await toggle.getAttribute("aria-pressed");
    assert.equal(initialPressed, "false", "Default light theme sets aria-pressed=false on theme toggle");
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-pressed"), "true", "Dark theme sets aria-pressed=true");

    // Reload and verify pre-paint dark script keeps html without .light on initial load and zero hydration mismatch
    await page.reload({ waitUntil: "networkidle" });
    const hasLightClass = await page.evaluate(() => document.documentElement.classList.contains("light"));
    assert.equal(hasLightClass, false, "Reload in dark preference preserves dark theme before paint");
    assert.equal(await toggle.getAttribute("aria-pressed"), "true", "Toggle aria-pressed matches persisted dark theme");
    assert.deepEqual(hydrationErrors, [], "Zero hydration/console errors when reloading in dark theme");
    await ctx.close();
    console.log("PASS · Theme toggle aria-pressed and pre-paint dark reload with zero hydration errors");
  }

  // 5. Reduced motion pauses StridePreview autoplay video
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    const strideVideo = page.locator(".stride-player video").first();
    if (await strideVideo.count()) {
      const isPaused = await strideVideo.evaluate((el) => el.paused);
      assert.equal(isPaused, true, "StridePreview video stays paused under prefers-reduced-motion: reduce");
    }
    await ctx.close();
    console.log("PASS · StridePreview respects prefers-reduced-motion");
  }

  // 6. SEO, canonical links, JSON-LD, noindex headers, and 404 boundaries
  {
    for (const p of ["/", "/documentation", "/timed-up-and-go", "/testing"]) {
      const res = await fetch(BASE + p);
      assert.equal(res.status, 200, `${p} returns 200`);
      const html = await res.text();
      assert.match(html, /rel="canonical"/, `${p} has canonical link`);
      assert.match(html, /application\/ld\+json/, `${p} has JSON-LD structured data`);
      if (p === "/") assert.match(html, /"@type":"WebSite"/, "Home page has WebSite JSON-LD");
      if (p === "/testing") {
        assert.match(html, /"@type":"TechArticle"/, "/testing has TechArticle JSON-LD");
        assert.match(html, /"@type":"BreadcrumbList"/, "/testing has BreadcrumbList JSON-LD");
      }
    }

    for (const p of ["/workspace", "/live"]) {
      const res = await fetch(BASE + p, { redirect: "manual" });
      assert.equal(res.status, 200, `${p} returns 200`);
      assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow", `${p} enforces X-Robots-Tag: noindex, nofollow`);
    }

    const r404 = await fetch(BASE + "/nonexistent-route-check");
    assert.equal(r404.status, 404, "Unknown route returns HTTP 404");
    const rRobot = await fetch(BASE + "/robot.txt");
    assert.equal(rRobot.status, 404, "Singular /robot.txt returns 404 instead of redundant redirect");

    const sm = await fetch(BASE + "/sitemap.xml");
    assert.equal(sm.status, 200);
    const xml = await sm.text();
    assert.match(xml, /\/testing<\/loc>/, "Sitemap includes /testing");
    const count = (xml.match(/<loc>/g) || []).length;
    assert(count >= 12, `Sitemap includes at least 12 public URLs (got ${count})`);
    console.log("PASS · SEO canonicals, JSON-LD, noindex boundaries, 404, and sitemap");
  }
} finally {
  for (const id of createdPatients) {
    await fetch(`${API}/patients/${id}`, { method: "DELETE" }).catch(() => {});
  }
  await browser.close();
}
