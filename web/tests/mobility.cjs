const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch();
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(9000);
    const user = "first";
    await p.route("**/auth/v1/**", (r) =>
      r.fulfill({
        json: {
          access_token: "test-" + user,
          refresh_token: "refresh",
          expires_in: 3600,
          token_type: "bearer",
          user: {
            user_metadata: {
              profession: "Personal use",
              full_name: "Test User",
              country: "India",
            },
            id: user,
            email: user + "@example.org",
          },
        },
      }),
    );
    await p.route("**/api/**", async (r) => {
      const response = await r.fetch({
        url:
          "http://127.0.0.1:8108" +
          new URL(r.request().url()).pathname.slice(4),
      });
      if (!response.ok()) console.log(response.status());
      await r.fulfill({ response });
    });
    const btn = (name) => p.getByRole("button", { name, exact: true }).first();
    await p.goto(
      (process.env.TEST_WEB_ORIGIN || "http://localhost:3000") + "/workspace",
    );
    await p.locator("[name=email]").fill("demo@example.org");
    await p.locator("[name=password]").fill("Test-only-1234");
    await btn("Sign in").click();
    await p.waitForURL((url) => url.pathname === "/");
    await p.locator('header a[href="/workspace"]:visible').first().click();
    await btn("Register patient").click();
    const field = (name) => p.locator('[name="' + name + '"]:visible').first();
    for (const [k, v] of Object.entries({
      age: "72",
      height: "170",
      weight: "68",
      measured_on: "2026-01-01",
    }))
      await field(k).fill(v);
    await p.getByText(/23.5/).first().waitFor();
    await p.screenshot({ path: "/tmp/intake.png", fullPage: true });
    await p.setViewportSize({ width: 390, height: 844 });
    for (let i = 0; i < 3; i++) await btn("Continue").click();
    await field("assessment_consent").check();
    await field("supervised").check();
    await btn("Save patient").click();
    await btn("New assessment").click();
    await p.getByText("Record a supervised assessment without video").click();
    for (const k of ["pain", "fatigue"]) await field(k).selectOption("Unknown");
    for (const k of ["assistance", "aid", "footwear", "camera", "changes"])
      await field(k).fill("Unknown");
    await field("quality").selectOption("Manual only");
    await field("seconds").fill("12");
    await field("age").fill("72");
    for (const k of [
      "consent",
      "supervised",
      "standard",
      "verified",
      "confirmed",
    ])
      await field(k).check();
    await btn("Save observation").click();
    await field("reviewed").check();
    await btn("Save review").click();
    await p.getByText(/At or above the 12/).waitFor();
    await p.screenshot({ path: "/tmp/report.png", fullPage: true });
    await p.emulateMedia({ media: "print" });
    if (await p.locator(".private-fields:visible").count())
      throw Error("Private fields visible");
    await p.pdf({ path: "/tmp/report.pdf", format: "A4" });
    console.log("Mobility pass");
  } finally {
    await b.close();
  }
})();
