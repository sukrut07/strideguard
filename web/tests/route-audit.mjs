import { chromium } from "playwright";
import assert from "node:assert/strict";
import { library } from "../src/app/library.ts";

const origin = "http://localhost:3000";
const routes = [
  "",
  "login",
  "reset",
  "signup",
  "profile",
  "workspace",
  "live",
  "companion",
  "testing",
  ...library.map(([slug]) => slug),
];
const browser = await chromium.launch();
const issues = [];
try {
  const p = await browser.newPage({ reducedMotion: "reduce" });
  await p.route("**/*", (r) => {
    const u = new URL(r.request().url());
    if (u.origin !== origin) return r.abort();
    if (u.pathname.startsWith("/api/"))
      return r.fulfill({ status: 401, json: { detail: "Session expired" } });
    return r.continue();
  });
  p.on("pageerror", (e) => issues.push([new URL(p.url()).pathname, e.name]));
  p.on("response", (r) => {
    if (r.status() >= 400 && !r.url().includes("/api/"))
      issues.push([new URL(r.url()).pathname, r.status()]);
  });
  const links = new Set();
  for (const route of routes) {
    await p.goto(origin + "/" + route, { waitUntil: "domcontentloaded" });
    for (const width of [320, 1920]) {
      await p.setViewportSize({ width, height: 900 });
      await p.waitForTimeout(180);
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      if (overflow > 1) issues.push([route, width, overflow]);
    }
    for (const path of await p
      .locator("a[href]")
      .evaluateAll((nodes) =>
        nodes
          .filter((a) => a.origin === location.origin)
          .map((a) => a.pathname),
      ))
      links.add(path);
  }
  for (const path of links) {
    if (routes.includes(path.slice(1)) || path.startsWith("/api/")) continue;
    const res = await p.request.head(origin + path, { maxRedirects: 0 });
    if (res.status() >= 400) issues.push([path, res.status()]);
  }
  console.log(routes.length, "page paths", links.size, "linked paths", issues);
  assert.deepEqual(issues, []);
} finally {
  await browser.close();
}
