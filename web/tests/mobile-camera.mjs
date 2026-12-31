import { chromium, devices, webkit } from "playwright";
import assert from "node:assert/strict";
import { workspaceSession } from "./workspace-session.mjs";
import { fillIntake } from "./live-intake.mjs";
const base = process.env.TEST_WEB_ORIGIN || "http://localhost:3000";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const failures = [];
for (const [engine, names] of [
  [chromium, ["Pixel 7", "Galaxy A55", "Galaxy Tab S9"]],
  [webkit, ["iPhone SE", "iPhone 13", "iPad Mini"]],
]) {
  if(process.env.ENGINE && process.env.ENGINE!==engine.name()) continue;
  const b = await engine.launch(
    engine === chromium
      ? {
          args: [
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
            "--disable-webgl",
          ],
        }
      : {},
  );
  console.log(engine.name(), b.version());
  try {
    for (const name of names) {
      const p = await b.newPage({ ...devices[name], reducedMotion: "reduce", serviceWorkers:"block" });
      p.setDefaultTimeout(10000);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.name));
      try {
        await p.addInitScript(() => {
          window.attempts = [];
          window.streams = [];
          window.peak = 0;
          window.probes = 0;
          const ctx = CanvasRenderingContext2D.prototype,
            read = ctx.getImageData;
          ctx.getImageData = function (...args) {
            if (args[2] === 32 && args[3] === 20) window.probes++;
            return read.apply(this, args);
          };
          const m = navigator.mediaDevices;
          if (!m) return;
          const get = m.getUserMedia.bind(m);
          m.getUserMedia = async (options) => {
            attempts.push(options);
            const stream = await get(options);
            const t = stream.getVideoTracks()[0],
              settings = t.getSettings.bind(t);
            // Fake device supplies pixels. Model lens metadata the hardware cannot expose.
            t.getSettings = () => ({
              ...settings(),
              facingMode: options.video.facingMode?.ideal,
            });
            streams.push(t);
            window.peak = Math.max(
              peak,
              streams.filter((t) => t.readyState === "live").length,
            );
            return stream;
          };
        });
        await workspaceSession(p);
        await p.goto(base + "/workspace#Live-Detection");
        await fillIntake(p, true);
        const button = (name) =>
          p.getByRole("button", { name, exact: true }).first();
        assert.equal(await p.evaluate(() => attempts.length), 0);
        await p.getByText("Rear camera preferred", { exact: true }).waitFor();
        const fits = async () =>
          assert(
            await p.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth + 1,
            ),
          );
        await fits();
        if (engine === webkit) {
          await button("Camera settings").click();
          await fits();
          await button("Flip · Switch camera").click();
          await p
            .getByText("Front camera preferred", { exact: true })
            .waitFor();
          console.log(name, "layout and lens preference passed");
          continue;
        }
        const cdp = await p.context().newCDPSession(p);
        await cdp.send("Performance.enable");
        async function snapshot() {
          await cdp.send("HeapProfiler.collectGarbage");
          return Object.fromEntries(
            (await cdp.send("Performance.getMetrics")).metrics
              .filter((m) =>
                ["JSHeapUsedSize", "Nodes", "JSEventListeners"].includes(
                  m.name,
                ),
              )
              .map((m) => [m.name, m.value]),
          );
        }
        const start = Date.now();
        await button("Enable Camera").click();
        const ready = () => p.locator("[data-runtime]").waitFor();
        await ready();
        console.log(name, "init", Date.now() - start, await snapshot());
        const constraints = await p.evaluate(() => attempts[0]);
        assert.equal(constraints.audio, false);
        assert.equal(constraints.video.facingMode.ideal, "environment");
        assert.equal(constraints.video.height.ideal, 720);
        assert.equal(constraints.video.width.ideal, 1280);
        assert.equal(constraints.video.frameRate.ideal, 30);
        const stress = name === "Pixel 7";
        for (let i = 1; i <= (stress ? 30 : 2); i++) {
          await button("Flip · Switch camera").click();
          await p.waitForFunction((n) => attempts.length === n, i + 1);
          await ready();
          assert.equal(
            await p.evaluate(() => attempts.at(-1).video.facingMode.ideal),
            i % 2 ? "user" : "environment",
          );
          assert.equal(
            await p
              .locator(".camera-stage video")
              .evaluate(
                (v) => getComputedStyle(v.parentElement).transform !== "none",
              ),
            !!(i % 2),
          );
        }
        console.log(name, "switches", await snapshot());
        const { width, height } = devices[name].viewport;
        for (let i = 0; i < (stress ? 20 : 2); i++) {
          await p.setViewportSize(
            i % 2 ? { width, height } : { width: height, height: width },
          );
          await p.waitForTimeout(180);
          await fits();
          await p.waitForFunction(() => {
            const v = document.querySelector(".camera-stage video"),
              c = document.querySelector(".camera-stage canvas"),
              r = c.getBoundingClientRect();
            return (
              r.width > 0 &&
              Math.abs(r.width / r.height - v.videoWidth / v.videoHeight) <
                0.01 &&
              Math.abs(r.width - v.getBoundingClientRect().width) < 1
            );
          });
        }
        console.log(name, "rotations", await snapshot());
        await button("Camera settings").click();
        await p.getByLabel("Camera setup", { exact: true }).waitFor();
        await fits();
        await p.getByLabel("Capture profile").selectOption("640");
        await p.waitForFunction(
          () => attempts.at(-1).video.width.ideal === 640,
        );
        await ready();
        await button("Pause camera").click();
        const stopped = async () => {
          await p.waitForFunction(() =>
            streams.every((t) => t.readyState === "ended"),
          );
          const n = await p.evaluate(() => probes);
          await p.waitForTimeout(250);
          assert.equal(await p.evaluate(() => probes), n);
        };
        await stopped();
        await button("Enable Camera").click();
        await ready();
        for (const event of ["mute", "ended", "pagehide", "visibilitychange"]) {
          await p.evaluate((type) => {
            if (type === "pagehide")
              window.dispatchEvent(new PageTransitionEvent("pagehide"));
            else if (type === "visibilitychange") {
              Object.defineProperty(document, "hidden", {
                value: true,
                configurable: true,
              });
              document.dispatchEvent(new Event(type));
              delete document.hidden;
              document.dispatchEvent(new Event(type));
            } else streams.at(-1).dispatchEvent(new Event(type));
          }, event);
          await stopped();
          await p
            .locator(".camera-stage button")
            .filter({ hasText: /Retry camera|Enable Camera/ })
            .first()
            .click();
          await ready();
        }
        await button("Stop camera").click();
        await stopped();
        assert.equal(await p.evaluate(() => peak), 1);
        console.log(name, "PASS", await snapshot());
      } catch (e) {
        failures.push([name, e.message.slice(0, 250)]);
        console.log(failures.at(-1));
      } finally {
        if (errors.length) failures.push([name, errors]);
        await p.close();
      }
    }
  } finally {
    await b.close();
  }
}
assert.deepEqual(failures, []);
