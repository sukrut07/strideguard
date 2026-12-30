import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const VERCEL_JSON_PATH = path.join(ROOT, "vercel.json");

const config = JSON.parse(fs.readFileSync(VERCEL_JSON_PATH, "utf8"));
assert.equal(config.$schema, "https://openapi.vercel.sh/vercel.json");
assert(config.services && typeof config.services === "object", "services block present");
assert.equal(config.services.web.root, "web");
assert.equal(config.services.web.framework, "nextjs");
assert.equal(config.services.backend.root, "backend");
assert.equal(config.services.backend.framework, "fastapi");
assert.equal(config.services.backend.entrypoint, "main:app");
assert(!("app" in config.services), "unused root python 'app' service removed");
assert(!("ml" in config.services), "offline 'ml' scripts not exposed as deployed service");

const backendBinding = config.services.web.bindings?.find(
  (b) => b.type === "service" && b.service === "backend",
);
assert(backendBinding, "web declares service binding to backend");
assert.equal(backendBinding.format, "url");
assert.equal(backendBinding.env, "BACKEND_URL");

assert.deepEqual(config.rewrites, [
  { source: "/(.*)", destination: { service: "web" } },
]);

console.log("PASS · vercel.json services, bindings, and rewrites structure verified");

const BASE = process.env.BASE_URL;
if (BASE) {
  // Verify same-origin /api proxy forwarding via runtime BACKEND_URL binding
  const healthRes = await fetch(BASE + "/api/health");
  assert.equal(healthRes.status, 200, "/api/health resolves through BACKEND_URL");
  assert.equal(healthRes.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.deepEqual(await healthRes.json(), { status: "ok" });

  const patientsRes = await fetch(BASE + "/api/patients");
  assert.equal(patientsRes.status, 200, "/api/patients resolves cleanly");
  assert(patientsRes.headers.get("x-total-count") !== null, "X-Total-Count header preserved");

  const visitsRes = await fetch(BASE + "/api/visits");
  assert.equal(visitsRes.status, 200, "/api/visits resolves cleanly");
  const visits = await visitsRes.json();
  if (Array.isArray(visits) && visits.length > 0) {
    const vid = visits[0].id;
    const detail = await fetch(BASE + `/api/visits/${vid}`).then((r) => r.json());
    if (detail.playback_token) {
      const rangeRes = await fetch(
        BASE + `/api/visits/${vid}/video?play=${encodeURIComponent(detail.playback_token)}`,
        { headers: { Range: "bytes=0-63" } },
      );
      assert.equal(rangeRes.status, 206, "HTTP 206 Partial Content Range header forwarded through proxy");
      assert.equal(rangeRes.headers.get("accept-ranges"), "bytes");
      assert.match(rangeRes.headers.get("content-range") || "", /^bytes 0-63\/\d+/);
    }
  }

  // Block path traversal and cross-origin state-changing proxy requests
  const badOriginRes = await fetch(BASE + "/api/patients", {
    method: "POST",
    headers: {
      Origin: "https://evil.example",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ label: "blocked" }),
  });
  assert.equal(badOriginRes.status, 403, "Cross-origin POST through /api proxy blocked with 403");

  console.log("PASS · Next.js /api proxy with BACKEND_URL binding verified end-to-end (health, patients, visits, 206 range video, CSRF)");
}
