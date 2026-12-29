import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import assert from "node:assert/strict";
const folder = process.argv[2];
const probes = JSON.parse(readFileSync(join(folder, "probes.json")));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.route("http://localhost/**", (route) => {
    const file = basename(route.request().url());
    if (file === "lab")
      return route.fulfill({
        contentType: "text/html",
        headers: {
          "Cross-Origin-Opener-Policy": "same-origin",
          "Cross-Origin-Embedder-Policy": "require-corp",
        },
        body: '<script src="/ort.wasm.min.js"></script>',
      });
    const path =
      file === "classifier.onnx"
        ? join(folder, file)
        : join("node_modules/onnxruntime-web/dist", file);
    return route.fulfill({
      path,
      contentType: file.endsWith("wasm")
        ? "application/wasm"
        : file.endsWith("onnx")
          ? "application/octet-stream"
          : "text/javascript",
    });
  });
  await page.goto("http://localhost/lab");
  const result = await page.evaluate(async ({ x, p, shape }) => {
    ort.env.wasm.numThreads = 1;
    const session = await ort.InferenceSession.create("/classifier.onnx", {
      executionProviders: ["wasm"],
    });
    const times = [];
    let error = 0;
    for (let pass = 0; pass < 6; pass++)
      for (let i = 0; i < x.length; i++) {
        const a = x[i].flat();
        if (
          a.length !== shape.reduce((v, w) => v * w) ||
          !a.every(Number.isFinite)
        )
          throw Error("Invalid input");
        const feeds = {
          [session.inputNames[0]]: new ort.Tensor(
            "float32",
            Float32Array.from(a),
            shape,
          ),
        };
        const start = performance.now();
        const output = await session.run(feeds);
        if (pass) times.push((performance.now() - start) * 1000);
        const probability = output[session.outputNames.at(-1)].data.at(-1);
        error = Math.max(error, Math.abs(probability - p[i]));
      }
    times.sort((a, b) => a - b);
    const q = (n) => times[Math.floor(n * times.length)];
    return {
      probes: x.length,
      error,
      p50_us: q(0.5),
      p95_us: q(0.95),
      p99_us: q(0.99),
      mean_us: times.reduce((a, b) => a + b) / times.length,
    };
  }, probes);
  console.log("Chromium WASM", result);
  assert(result.error < 0.0001);
  writeFileSync(join(folder, "browser.json"), JSON.stringify(result));
} finally {
  await browser.close();
}
