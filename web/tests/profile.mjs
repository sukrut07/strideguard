import { chromium } from "playwright";
import assert from "node:assert/strict";
const base = process.env.TEST_WEB_ORIGIN || "http://localhost:3000";
const browser = await chromium.launch();
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(14000);
  const user = {
    id: "sample",
    email: "sample@example.org",
    user_metadata: { full_name: "Example Person" },
    app_metadata: { provider: "google" },
  };
  await p.route("**/auth/v1/**", (r) => {
    if (r.request().method() === "PUT") {
      const data = r.request().postDataJSON().data;
      assert(!data.role && !data.email && !data.password);
      user.user_metadata = { ...user.user_metadata, ...data };
      return r.fulfill({ json: user });
    }
    return r.fulfill({
      json: {
        access_token: "fake-test",
        refresh_token: "test",
        expires_in: 3600,
        token_type: "bearer",
        user,
      },
    });
  });
  await p.route("**/api/**", (r) => r.fulfill({ json: [] }));
  await p.route("**/api/identity", (r) =>
    r.fulfill({ json: { clinical: true, roles: [] } }),
  );
  await p.goto(base + "/login");
  await p.locator("[name=email]").fill(user.email);
  await p.locator("[name=password]").fill("test-only-1234");
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.waitForURL((url) => url.pathname === "/");
  await p.goto(base + "/workspace");
  await p.getByText("Complete your profile").waitFor();
  await p.locator("[name=profession]").selectOption("Doctor");
  assert.equal(await p.locator("progress").getAttribute("value"), "2");
  for (const input of await p.locator("fieldset input").all())
    await input.fill("Example");
  await p.getByText("100%").waitFor();
  await p.getByText("Save and continue").click();
  await p.locator(".rail").getByText("Profile", { exact: true }).click();
  await p.getByText("My profile").waitFor();
  await p.setViewportSize({ width: 320, height: 780 });
  await p.locator("[name=country]").fill("India");
  await p.getByText("Save changes").click();
  await p.getByText("Profile saved.").waitFor();
  await p.reload();
  await p.locator("[name=country]").waitFor();
  assert.equal(await p.locator("[name=country]").inputValue(), "India");
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  console.log("Profile completion, editing, reload and mobile passed");
} finally {
  await browser.close();
}
