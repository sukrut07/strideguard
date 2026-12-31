import assert from "node:assert/strict";
import { chromium } from "playwright";
import { workspaceSession } from "./workspace-session.mjs";
const browser = await chromium.launch();
try {
  const base = process.env.TEST_WEB_ORIGIN || "http://localhost:3000";
  const context = await browser.newContext();
  context.setDefaultTimeout(8000);
  let requests = 0;
  await context.route("**/auth/v1/recover**", async (r) => {
    requests++;
    await new Promise((resolve) => setTimeout(resolve, 250));
    await r.fulfill(
      requests === 1
        ? { status: 400, json: { message: "invalid" } }
        : { json: {} },
    );
  });
  const p = await context.newPage();
  await p.goto(base + "/reset");
  const submit = p.getByRole("button", { name: "Send recovery link" });
  const email = p.locator("input[type=email]");
  await email.fill("incomplete");
  await submit.click();
  assert.equal(requests, 0);
  await email.fill("fictional@example.org");
  await submit.click();
  assert(await submit.isDisabled());
  await p.getByText(/Could not complete/).waitFor();
  await submit.click();
  await p.getByText(/Check your email/).waitFor();
  assert.equal(requests, 2);
  console.log("Recovery validation, duplicate guard and retry passed");
  const account = await context.newPage();
  await workspaceSession(account);
  await account.goto(base + "/profile");
  await p.reload();
  const field = p.locator("input[type=password]");
  await field.fill("fictional-unsaved-input");
  await account.getByRole("button", { name: "Sign out" }).click();
  await email.waitFor();
  assert.equal(
    (await email.inputValue()).length,
    0,
    "Recovery field must be empty after logout",
  );
  console.log("Cross-tab reset cleared");
} finally {
  await browser.close();
}
