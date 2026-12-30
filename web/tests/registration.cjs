const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch();
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(10000);
    const site = process.env.BASE || "http://localhost:3000";
    let request;
    await p.route("**/auth/v1/**", (r) => {
      request = r.request().postDataJSON();
      return r.fulfill({
        json: { id: "example", email: "test@example.org", identities: [] },
      });
    });
    await p.goto(site);
    await p.locator('header a[href="/signup"]:visible').first().click();
    await p.getByRole("group", { name: "Professional details" }).waitFor();
    assert.equal(await p.getByRole("checkbox").count(), 0);
    await p.locator("[name=profession]").selectOption("Doctor");
    for (const k of [
      "full_name",
      "organization",
      "country",
      "specialty",
      "registration_number",
      "licensing_body",
    ])
      await p.locator("[name=" + k + "]").fill("Example");
    await p.locator("[name=email]").fill("test@example.org");
    await p.locator("[name=password]").fill("test-only-123");
    await p.locator("[name=confirmation]").fill("different");
    for (const width of [1470, 390, 320]) {
      await p.setViewportSize({ width, height: 800 });
      await p.waitForTimeout(250);
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
    }
    const submit = p.getByRole("button", { name: "Create account" });
    await submit.click();
    await p.getByText("The passwords do not match.").waitFor();
    assert(!request);
    await p.locator("[name=confirmation]").fill("test-only-123");
    await submit.click();
    await p.getByText("Check your email", { exact: true }).waitFor();
    assert.equal(request.data.profession, "Doctor");
    assert.equal(request.data.registration_number, "Example");
    assert(!request.data.role);
    assert(!request.data.password);
    await p.locator(".access-body a").click();
    await p.getByRole("button", { name: "Sign in", exact: true }).waitFor();
    console.log("Registration, layout and sign-in link passed");
  } finally {
    await b.close();
  }
})();
