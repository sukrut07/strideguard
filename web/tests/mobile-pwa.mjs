import { chromium, devices } from "playwright";
import assert from "node:assert/strict";
const base = process.env.TEST_WEB_ORIGIN || "http://localhost:3000";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const b = await chromium.launch();
try {
  const p = await b.newPage(devices["Pixel 7"]);
  p.setDefaultTimeout(10000);
  await p.goto(base);
  await p.waitForFunction(() => !!navigator.serviceWorker?.controller);
  const manifest = await p.evaluate(
    async () =>
      await (
        await fetch(document.querySelector("link[rel=manifest]").href)
      ).json(),
  );
  assert.equal(manifest.display, "standalone");
  for (const size of [192, 512]) {
    const icon = manifest.icons.find((i) => i.sizes === size + "x" + size);
    assert(icon);
    const shape = await p.evaluate(async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, icon.src);
    assert.deepEqual(shape, [size, size]);
  }
  await p.context().setOffline(true);
  await p.getByText(/Offline · Reconnect/).waitFor();
  assert(
    await p.evaluate(() =>
      fetch("/api/identity").then(
        () => false,
        () => true,
      ),
    ),
  );
  const res = await p.goto(base + "/workspace");
  assert.equal(res.status(), 503);
  await p.getByRole("heading", { name: "StrideGuard is offline" }).waitFor();
  await p.context().setOffline(false);
  await p.getByRole("link", { name: "Retry StrideGuard" }).click();
  await p.waitForURL(base + "/");
  assert.deepEqual(await p.evaluate(() => caches.keys()), []);
  console.log(
    "Manifest, offline shell, recovery and empty Cache Storage passed",
  );
} finally {
  await b.close();
}
