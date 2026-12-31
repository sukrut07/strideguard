// Keep workspace browser tests independent of hosted credentials and patient data.
export async function workspaceSession(page) {
  await page.route("**/auth/v1/**", (r) =>
    r.fulfill({
      json: {
        access_token: "fake-test",
        refresh_token: "fake-refresh",
        expires_in: 3600,
        token_type: "bearer",
        user: {
          user_metadata: {
            profession: "Personal use",
            full_name: "Test User",
            country: "India",
          },
          id: "fictional",
          email: "fictional@example.org",
        },
      },
    }),
  );
  await page.route("**/api/**", (r) => r.fulfill({ json: [] }));
  await page.route("**/api/identity", (r) =>
    r.fulfill({ json: { clinical: true, roles: [] } }),
  );
  await page.goto(
    (process.env.TEST_WEB_ORIGIN || "http://localhost:3000") + "/workspace",
  );
  const email = page.locator("[name=email]");
  await email.or(page.locator(".rail")).first().waitFor({ state: "attached" });
  if (await email.isVisible()) {
    await email.fill("fictional@example.org");
    await page.locator("[name=password]").fill("Test-only-1234");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/");
    const menu = page
      .locator("header details summary")
      .filter({ hasText: "Menu" });
    if (await menu.isVisible()) await menu.click();
    await page.locator('header a[href="/workspace"]:visible').first().click();
  }
  await page.locator(".rail").waitFor({ state: "attached" });
}
