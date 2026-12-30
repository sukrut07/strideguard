export async function fillIntake(page, mock = false) {
  if (mock)
    await page.route("**/api/patients", (r) =>
      r.fulfill({
        json:
          r.request().method() === "POST"
            ? {
                id: "00000000-0000-4000-8000-000000000001",
                label: "DEMO-01",
                history: "",
                created_at: new Date().toISOString(),
              }
            : [],
      }),
    );
  const form = page.locator(".live-intake");
  await form.getByLabel("Age today").fill("42");
  for (const [key, value] of Object.entries({
    code: "DEMO-01",
    operator: "A. Patel (fictional)",
    profession: "Private physiotherapist",
    organization: "Example Movement Clinic",
    license: "DEMO only",
    consultant: "Dr R. Shah (fictional)",
    goal: "Rise from a low chair comfortably",
    limits: "Supervised example only. No unsupported tests at home.",
  }))
    await form.locator('[name="' + key + '"]').fill(value);
  await form.getByLabel("Approved movements").selectOption("Mobility review");
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "Continue to live session" }).click();
  await page.locator(".desk").waitFor();
}
