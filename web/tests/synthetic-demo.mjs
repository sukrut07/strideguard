// Build in isolation so the test double never enters an application build.
import {
  mkdtemp,
  cp,
  symlink,
  readFile,
  writeFile,
  rm,
} from "node:fs/promises";
import { execFileSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
const root = await mkdtemp(join(tmpdir(), "stride-qa-"));
const cwd = join(root, "web");
const port = 3119,
  origin = "http://127.0.0.1:" + port;
let server;
try {
  for (const f of [
    "src",
    "public",
    "tsconfig.json",
    "package.json",
    "postcss.config.mjs",
    "next.config.mjs",
    "tests/fixtures/synthetic-vision.mjs",
  ])
    await cp(f, join(cwd, f), { recursive: true });
  await symlink(
    join(process.cwd(), "node_modules"),
    join(cwd, "node_modules"),
    "dir",
  );
  const config = join(cwd, "next.config.mjs");
  const source = await readFile(config, "utf8");
  assert(source.includes("const nextConfig = {"));
  await writeFile(
    config,
    source.replace(
      "const nextConfig = {",
      `const nextConfig = {
 webpack(config){config.resolve.alias["@mediapipe/tasks-vision$"]=path.resolve(__dirname,"tests/fixtures/synthetic-vision.mjs");return config;},`,
    ),
  );
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    NEXT_PUBLIC_DEMO_MODE: "true",
    BACKEND_URL: "http://127.0.0.1:8119",
    NEXT_TELEMETRY_DISABLED: "1",
  };
  const next = join(cwd, "node_modules/.bin/next");
  execFileSync(next, ["build", "--webpack"], { env, cwd, stdio: "inherit" });
  server = spawn(next, ["start", "-p", String(port), "-H", "127.0.0.1"], {
    env,
    cwd,
    stdio: "inherit",
  });
  for (let i = 0; i < 100; i++) {
    await delay(100);
    if (server.exitCode !== null) throw Error("Demo server failed");
    if (
      await fetch(origin)
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
  }
  const failed = [];
  for (const script of ["live-report", "guided-clinical", "guided", "studio"]) {
    console.log("Testing", script);
    const child = spawn(process.execPath, ["tests/" + script + ".mjs"], {
      stdio: "inherit",
      env: {
        ...env,
        TEST_WEB_ORIGIN: origin,
        SYNTHETIC_POSE: "1",
        SAMPLE_PDF: join(root, "fictional.pdf"),
      },
    });
    const [code] = await once(child, "exit");
    if (code !== 0) failed.push(script);
  }
  assert.deepEqual(failed, []);
  const pdf = await readFile(join(root, "fictional.pdf"));
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  console.log("PDF bytes", pdf.length);
} finally {
  if (server && server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
  await rm(root, { recursive: true, force: true });
}
