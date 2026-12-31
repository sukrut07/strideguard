import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch();
try {
  for (const [name, latency, down, up, rate] of [
    ["4G", 80, 4000, 1500, 1],
    ["3G", 400, 400, 150, 4],
  ]) {
    const ctx = await b.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: "reduce",
    });
    const p = await ctx.newPage();
    const cdp = await ctx.newCDPSession(p);
    await cdp.send("Network.enable");
    await cdp.send("Performance.enable");
    await cdp.send("Emulation.setCPUThrottlingRate", { rate });
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency,
      downloadThroughput: down * 125,
      uploadThroughput: up * 125,
    });
    await p.addInitScript(() => {
      window.measurements = { events: [], lcp: 0, cls: 0 };
      for (const type of [
        "largest-contentful-paint",
        "layout-shift",
        "event",
      ]) {
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) {
            if (type === "event" && e.interactionId)
              measurements.events.push(e.duration);
            if (type === "layout-shift" && !e.hadRecentInput)
              measurements.cls += e.value;
            if (type === "largest-contentful-paint")
              measurements.lcp = e.startTime;
          }
        }).observe({ type, buffered: true, durationThreshold: 16 });
      }
    });
    for (const cache of ["cold", "warm"]) {
      const start = Date.now();
      const get = async () =>
        Object.fromEntries(
          (await cdp.send("Performance.getMetrics")).metrics.map((m) => [
            m.name,
            m.value,
          ]),
        );
      await p.goto(process.env.TEST_WEB_ORIGIN || "http://localhost:3000/", {
        waitUntil: "networkidle",
        timeout: 100000,
      });
      const summary = await p.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0],
          assets = performance.getEntriesByType("resource");
        return {
          ttfb: nav.responseStart,
          fcp: performance.getEntriesByName("first-contentful-paint")[0]
            ?.startTime,
          lcp: measurements.lcp,
          cls: measurements.cls,
          bytes: assets.reduce((n, r) => n + r.transferSize, nav.transferSize),
          js: assets
            .filter((r) => new URL(r.name).pathname.endsWith(".js"))
            .reduce((n, r) => n + r.encodedBodySize, 0),
        };
      });
      const after = await get();
      const duration = Date.now() - start;
      const panel = p.locator(".ag-panel").nth(3);
      await panel.locator("button").tap();
      await panel.locator(".ag-answers").waitFor();
      await p.waitForTimeout(400);
      const events = await p.evaluate(() => measurements.events);
      console.log(
        name,
        cache,
        JSON.stringify({
          ...summary,
          duration,
          busyPercent: (100000 * after.TaskDuration) / duration,
          heap: after.JSHeapUsedSize,
          slowestInteraction: events.length ? Math.max(...events) : null,
        }),
      );
    }
    await cdp.send("Network.emulateNetworkConditions", {
      offline: true,
      latency: 0,
      downloadThroughput: 0,
      uploadThroughput: 0,
    });
    assert(
      await p.evaluate(() =>
        fetch("/testing?offline=1", { cache: "no-store" }).then(
          () => false,
          () => true,
        ),
      ),
    );
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
    assert(await p.evaluate(() => fetch("/testing").then((r) => r.ok)));
    console.log(name, "offline and online passed");
    await ctx.close();
  }
} finally {
  await b.close();
}
