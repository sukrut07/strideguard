import { chromium, devices } from "playwright";
import assert from "node:assert/strict";
import { workspaceSession } from "./workspace-session.mjs";

const origin = process.env.TEST_WEB_ORIGIN || "http://localhost:3000";
assert(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));

const browser = await chromium.launch({
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--disable-webgl",
  ],
});

try {
  const page = await browser.newPage({
    ...devices["Pixel 7"],
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.addInitScript(() => {
    window.cameraRequests = [];
    window.trackedStreams = [];
    const media = navigator.mediaDevices;
    if (!media) return;
    const origGet = media.getUserMedia.bind(media);
    media.getUserMedia = async (constraints) => {
      window.cameraRequests.push(constraints);
      const stream = await origGet(constraints);
      const track = stream.getVideoTracks()[0];
      if (track) {
        const origSettings = track.getSettings.bind(track);
        track.getSettings = () => ({
          ...origSettings(),
          facingMode: constraints?.video?.facingMode?.ideal || "environment",
          deviceId: constraints?.video?.deviceId?.exact || "mock-cam-1",
        });
        window.trackedStreams.push(track);
      }
      return stream;
    };
    media.enumerateDevices = async () => [
      { deviceId: "mock-back", kind: "videoinput", label: "Rear Camera", groupId: "g1" },
      { deviceId: "mock-front", kind: "videoinput", label: "Front Camera", groupId: "g1" },
    ];
  });

  await workspaceSession(page);

  assert.equal(
    (await page.locator(".dash-toolbar details summary").innerText()).trim(),
    "Test User",
  );

  const patient = {
    id: "10000000-0000-4000-8000-000000000010",
    label: "SG-MOBILE-QA",
    history: "Right knee stiffness reported",
    created_at: new Date().toISOString(),
    profile: { age: 68, assessment_consent: true, supervised: true },
  };
  const visit = {
    id: "20000000-0000-4000-8000-000000000010",
    created_at: new Date().toISOString(),
    patient: patient.id,
    status: "complete",
    reviewed: false,
    notes: "",
    diagnosis: "",
    setup: {
      context: {
        test: "TUG",
        consent: true,
        supervised: true,
        suitable: true,
        confirmed: true,
        standard: true,
        verified: true,
        quality: "Visible",
        camera: "Side",
        pain: "2",
        fatigue: "1",
        aid: "None",
        footwear: "Shoes",
        changes: "None",
        modifications: "",
        age: 68,
        seconds: 11.2,
      },
      snapshot: patient,
    },
    result: {
      metrics: { "Duration (s)": 11.2 },
      events: { Cue: 2.0, Standing: 3.1, Turn: 7.4, Seated: 13.2 },
      frames: [{ t: 1.0, knee: 165, points: [[0.5, 0.5, 0, 0.95]] }],
    },
    interpretation: {
      purpose: "Functional mobility from Go until seated again",
      review_status: "Pending",
      measurement_source: "Clinician entry and MediaPipe estimates",
      camera_estimates: { "TUG time (s)": 11.2 },
      assessment_type: "TUG",
      measured_values: { "Duration (s)": 11.2 },
      applicability: "STANDARD",
      protocol_status: "Standard",
      quality_status: "Visible",
      observations: ["Duration (s) · 11.2"],
      limitations: ["Video timing uses the entered Go cue."],
      reference_observation: "Below the 12 s screening threshold. Review with other findings.",
      reference_eligibility: true,
      reference_source: "https://www.cdc.gov/steadi/media/pdfs/STEADI-Assessment-TUG-508.pdf",
      reference_version: "STEADI-2017-v1",
      confounding_factors: [],
    },
  };

  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/api/, "");
    const method = route.request().method();
    if (path === "/identity") return route.fulfill({ json: { clinical: true, roles: [] } });
    if (path === "/patients" && method === "GET") return route.fulfill({ json: [patient] });
    if (path === "/visits" && method === "GET") return route.fulfill({ json: [visit] });
    if (path === `/visits/${visit.id}` && method === "GET") return route.fulfill({ json: visit });
    if (path === "/guided/plan" && method === "POST") {
      return route.fulfill({
        json: {
          version: "guided-1",
          state: "AVAILABLE",
          reason: "Ready for preview",
          steps: ["rightArm"],
        },
      });
    }
    return route.fulfill({ status: 404, json: { detail: "Not mocked" } });
  });

  // 1. Verify TUG Capture mobile detection, rear default, and Switch camera
  await page.goto(`${origin}/workspace#Capture/${patient.id}`);
  await page.getByLabel(/participant consents/i).check();
  await page.getByLabel(/I will supervise/i).check();
  await page.getByRole("button", { name: "Choose assessment" }).click();
  await page.getByRole("button", { name: "Set up TUG" }).click();

  await page.getByText(/Mobile device detected/).waitFor();
  assert.equal(await page.getByLabel("Camera source").inputValue(), "environment");

  await page.getByRole("button", { name: "Enable camera" }).click();
  await page.waitForFunction(() => window.trackedStreams.length === 1);
  assert.equal(
    await page.evaluate(() => window.cameraRequests[0].video.facingMode.ideal),
    "environment",
  );

  await page.getByRole("button", { name: "Switch camera" }).click();
  await page.waitForFunction(() => window.trackedStreams.length === 2);
  assert.equal(
    await page.evaluate(() => window.cameraRequests[1].video.facingMode.ideal),
    "user",
  );
  await page.waitForFunction(() => window.trackedStreams[0]?.readyState === "ended");

  await page.getByRole("button", { name: "Switch camera" }).click();
  await page.waitForFunction(() => window.trackedStreams.length === 3);
  assert.equal(
    await page.evaluate(() => window.cameraRequests[2].video.facingMode.ideal),
    "environment",
  );
  await page.waitForFunction(() => window.trackedStreams[1]?.readyState === "ended");

  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    "Horizontal overflow in Capture mobile view",
  );
  await page.getByRole("button", { name: "Cancel" }).click();

  // 2. Verify Report Q&A + Non-diagnostic AI Review Assistant
  await page.goto(`${origin}/workspace#Report/${patient.id}/${visit.id}`);
  await page.getByText("Diagnosis review Q&A & AI assistant (non-diagnostic)").waitFor();
  await page.getByLabel(/Clinical exam correlation/).selectOption("Correlated with independent physical exam");
  await page.getByRole("button", { name: /Insert Q&A into observations/i }).click();

  const notesValue = await page.locator('textarea[name="notes"]').inputValue();
  assert.match(notesValue, /Correlated with independent physical exam/);
  assert.equal(await page.locator('textarea[name="diagnosis"]').inputValue(), "");

  await page.getByRole("button", { name: "Why isn't an automated diagnosis given?" }).click();
  await page.getByRole("log", { name: "Assessment review assistant log" })
    .getByText(/cannot make a medical diagnosis/i)
    .waitFor();

  await page.getByLabel(/Ask about this assessment/).fill("Summarize measurements");
  await page.getByRole("button", { name: /Ask (AI )?assistant/i }).click();
  await page.getByRole("log", { name: "Assessment review assistant log" })
    .getByText(/Events: Cue 2\.00 s/)
    .waitFor();

  await page.setViewportSize({ width: 320, height: 780 });
  await page.waitForTimeout(150);
  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    "Horizontal overflow in Report Q&A view at 320px",
  );

  // 3. Verify Guided Studio mobile detection and live Switch camera
  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto(`${origin}/workspace#Guided/${patient.id}`);
  await page.locator('[name="age"]').fill("68");
  await page.locator('[name="factors"]').fill("Side view");
  await page.locator('[name="restrictions"]').fill("None");
  await page.locator('[name="clearance"]').selectOption("proceed");
  for (const box of await page
    .locator(".sg-flow input[required][type=checkbox]")
    .all()) {
    await box.check();
  }
  await page.getByRole("button", { name: "Review plan" }).click();
  await page.getByRole("button", { name: /Confirm plan/i }).click();
  assert.equal(await page.getByLabel("Video source").inputValue(), "environment");
  await page.getByRole("button", { name: "Start camera" }).click();
  await page.waitForFunction(() => window.cameraRequests.length === 4);
  assert.equal(
    await page.evaluate(() => window.cameraRequests[3].video.facingMode.ideal),
    "environment",
  );
  await page.getByRole("button", { name: "Switch camera" }).click();
  await page.waitForFunction(() => window.cameraRequests.length === 5);
  assert.equal(
    await page.evaluate(() => window.cameraRequests[4].video.facingMode.ideal),
    "user",
  );

  // 4. Verify OAuth error notice, unconfirmed email resend, and profile continuation
  const authContext = await browser.newContext();
  const authPage = await authContext.newPage();
  authPage.setDefaultTimeout(10000);
  await authPage.goto(`${origin}/login?error=access_denied`);
  await authPage.getByRole("status").filter({ hasText: /Sign-in was cancelled/i }).waitFor();
  assert(!authPage.url().includes("access_denied"));

  let resentCalled = false;
  await authPage.route("**/auth/v1/token**", (route) =>
    route.fulfill({ status: 400, json: { error_description: "Email not confirmed", message: "Email not confirmed" } }),
  );
  await authPage.route("**/auth/v1/resend**", (route) => {
    resentCalled = true;
    return route.fulfill({ json: {} });
  });
  await authPage.locator('[name="email"]').fill("clinician@example.org");
  await authPage.locator('[name="password"]').fill("Test-only-1234");
  await authPage.getByRole("button", { name: "Sign in", exact: true }).click();
  await authPage.getByRole("button", { name: "Resend confirmation email" }).click();
  await authPage.getByText(/Confirmation email sent/i).waitFor();
  assert(resentCalled);
  await authContext.close();

  assert.deepEqual(errors, []);
  console.log("Mobile capture, studio camera switch, review Q&A, and auth flows passed");
} finally {
  await browser.close();
}
