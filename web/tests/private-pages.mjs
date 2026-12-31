import assert from "node:assert/strict";
const origin = process.env.TEST_WEB_ORIGIN || "http://localhost:3000";
for (const name of [
  "workspace",
  "live",
  "login",
  "signup",
  "reset",
  "companion",
  "profile",
]) {
  const res = await fetch(origin + "/" + name, {
    method: "HEAD",
    redirect: "manual",
  });
  assert.equal(res.status, 200, name);
  assert.match(res.headers.get("cache-control"), /private, no-store/, name);
  assert.match(res.headers.get("x-robots-tag"), /noindex/, name);
}
console.log("Private pages prevent shared caching and indexing");
