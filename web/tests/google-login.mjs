import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = process.env.TEST_WEB_ORIGIN || "http://localhost:3000";
const browser = await chromium.launch();
try {
  for (const [path, width] of [
    ["login", 1440],
    ["workspace", 360],
  ]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    page.setDefaultTimeout(6000);
    let enabled = false;
    await page.route("**/auth/v1/settings", (route) =>
      route.fulfill({ json: { external: { google: enabled } } }),
    );
    await page.route("**/auth/v1/authorize?*", (route) =>
      route.fulfill({ contentType: "text/html", body: "OAuth handoff" }),
    );
    await page.goto(base + "/" + path);
    const google = page.getByRole("button", { name: "Continue with Google" });
    if (path === "login") {
      // Leave the provider lookup pending until the client cancels it.
      await page.route("**/auth/v1/settings", () => {}, { times: 1 });
      await google.click();
      await page
        .getByRole("alert")
        .filter({ hasText: /Couldn’t start Google/ })
        .waitFor({ timeout: 20000 });
      assert(await google.isEnabled());
    }
    await google.click();
    await page
      .getByRole("alert")
      .filter({ hasText: /enabled yet/ })
      .waitFor();
    assert(await page.locator("[name=email]").isEnabled());
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    enabled = true;
    await google.click();
    await page.waitForURL("**/auth/v1/authorize?*");
    const params = new URL(page.url()).searchParams;
    assert.equal(params.get("provider"), "google");
    assert.equal(params.get("redirect_to"), base + "/login");
    console.log(path, "Google handoff and disabled provider passed");
  }
} finally {
  await browser.close();
}
