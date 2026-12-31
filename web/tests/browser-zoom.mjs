import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { workspaceSession } from "./workspace-session.mjs";

// Use real tab zoom in a disposable profile. CSS zoom and page scale do not
// exercise browser reflow at the same effective viewport.
const origin = process.env.TEST_WEB_ORIGIN || "http://localhost:3000";
assert(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
const dir = await mkdtemp(join(tmpdir(), "sg-zoom-"));
let context;
try {
  await writeFile(
    join(dir, "manifest.json"),
    JSON.stringify({
      name: "Local zoom test",
      version: "1.0",
      manifest_version: 3,
      background: { service_worker: "zoom.js" },
    }),
  );
  await writeFile(
    join(dir, "zoom.js"),
    "chrome.runtime.onInstalled.addListener(() => {});",
  );
  context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    viewport: { width: 1280, height: 960 },
    reducedMotion: "reduce",
    args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
  });
  const worker =
    context.serviceWorkers()[0] ||
    (await context.waitForEvent("serviceworker", { timeout: 10000 }));
  const p = context.pages()[0];
  p.setDefaultTimeout(8000);
  async function zoom(level) {
    await worker.evaluate(async (factor) => {
      const [tab] = await chrome.tabs.query({
        active: true,
        lastFocusedWindow: true,
      });
      await chrome.tabs.setZoom(tab.id, factor);
    }, level);
    await p.waitForFunction(
      (width) => Math.abs(innerWidth - width) <= 1,
      1280 / level,
    );
  }
  const failures = [];
  for (const route of ["", "login", "signup", "documentation", "workspace"]) {
    if (route === "workspace") await workspaceSession(p);
    else await p.goto(origin + "/" + route, { waitUntil: "networkidle" });
    for (const level of [2, 4]) {
      await zoom(level);
      await p.waitForTimeout(300);
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      console.log(route || "home", level, overflow);
      if (overflow > 1) failures.push([route, level, overflow]);
    }
    await zoom(1);
  }
  assert.deepEqual(failures, []);
} finally {
  await context?.close();
  await rm(dir, { force: true, recursive: true });
}
