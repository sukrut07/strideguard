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
