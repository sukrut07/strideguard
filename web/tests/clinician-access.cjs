const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch();
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(9000);
    let user = "first",
      pending = true;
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
    await p.route("**/api/**", (r) =>
      r.fulfill(
        pending
          ? {
              status: 403,
              json: { detail: "Verified clinician account required" },
            }
          : {
              json: r.request().url().endsWith("patients")
                ? [
                    {
                      id: user,
                      label: "Test-" + user,
                      created_at: new Date().toISOString(),
                      history: "",
                    },
                  ]
                : [],
            },
      ),
    );
    await p.route("**/api/identity", (r) =>
      r.fulfill({ json: { clinical: true, roles: ["clinical"] } }),
    );
    await p.goto((process.env.BASE || "http://localhost:3000") + "/workspace");
    const btn = (name) => p.getByRole("button", { name, exact: true });
    for (user of ["first", "second"]) {
      await btn("Sign in").waitFor();
      await p.locator("[name=email]").fill(user + "@example.org");
      await p.locator("[name=password]").fill("Test-only-1234");
      await btn("Sign in").click();
      await p.waitForURL((url) => url.pathname === "/");
      await p.locator('header a[href="/workspace"]:visible').first().click();
      if (pending) {
        await p.getByText("Approval pending").waitFor();
        pending = false;
        await btn("Check again").click();
      }
      await p
        .locator(".dash-toolbar details summary")
        .filter({ hasText: "Test User" })
        .waitFor();
      await p.locator(".rail").waitFor();
      await p.goto((process.env.BASE || "http://localhost:3000") + "/login");
      await p.waitForURL((url) => url.pathname === "/");
      await p.locator('header a[href="/workspace"]:visible').first().click();
      await p.locator(".rail").waitFor();
      await p.locator(".rail").getByText("Patients", { exact: true }).click();
      await p
        .getByText("Test-" + user, { exact: false })
        .filter({ visible: true })
        .first()
        .waitFor();
      if (user === "second" && (await p.getByText("Test-first").count()))
        throw Error("stale record");
      console.log(user, "ok");
      await p.locator(".dash-toolbar details summary").click();
      await p
        .locator(".dash-toolbar details")
        .getByText(user + "@example.org", { exact: true })
        .waitFor();
      await btn("Sign out").click();
    }
  } finally {
    await b.close();
  }
})();
