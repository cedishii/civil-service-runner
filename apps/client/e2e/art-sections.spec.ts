import { test, type Page } from "@playwright/test";

// Visual QA of every world area and gateway, both modes (run with ART_QA=1).
const DIR = process.env.ART_QA_DIR ?? "test-results/art";
test.skip(!process.env.ART_QA, "visual QA only");
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

/** Moves the run forward to z (clears the track and treats skipped corners as taken). */
async function teleport(page: Page, z: number) {
  await page.evaluate((z) => {
    const s = (window as any).__sim;
    s.junctions.forEach((j: any) => { if (j.z < z + 40) { j.turned = true; j.resolved = true; } });
    s.entities = [];
    s.z = z;
    s.distance = z;
    s.track.cursor = z + 20;
    s.nextJunctionZ = z + 70;
    s.nextEncounterZ = z + 400;
    s.encounters = [];
  }, z);
  await clearCards(page);
}

/** Answers any open question card so it doesn't cover the view. */
async function clearCards(page: Page) {
  for (let i = 0; i < 4; i++) {
    const c = page.locator(".qcard");
    if (!(await c.isVisible())) return;
    const b = c.locator("button.choice").first();
    if (await b.isVisible()) await b.click();
    else await c.getByRole("button", { name: "I don't know" }).click();
    await c.getByRole("button", { name: "Continue" }).click();
    await page.waitForTimeout(400);
  }
}

async function startRun(page: Page, mode: "city" | "temple") {
  await page.addInitScript((m) => { localStorage.setItem("e2e-hooks", "1"); localStorage.setItem("last-mode", m); }, mode);
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Start run" }).click();
  await page.locator("canvas").waitFor({ timeout: 60_000 });
  // stay alive and take every corner automatically
  await page.evaluate(() => setInterval(() => {
    const s = (window as any).__sim; if (!s) return; s.shield = true;
    const j = s.junctions.find((k: any) => !k.resolved && !k.turned && k.z - s.z < 8 && k.z - s.z > 0);
    if (j) s.input(j.dir);
  }, 40));
  await page.waitForTimeout(1500);
}

for (const mode of ["city", "temple"] as const) {
  test(`areas ${mode}`, async ({ page }) => {
    test.setTimeout(600_000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await startRun(page, mode);
    for (let k = 0; k < 3; k++) {
      await teleport(page, k * 480 + 140);
      await page.waitForTimeout(2500);
      await clearCards(page);
      await page.screenshot({ path: `${DIR}/s-${mode}-${k}-area.jpg`, type: "jpeg", quality: 85 });
      if (mode === "temple") {
        // the run-up to a corner
        for (let i = 0; i < 80; i++) {
          const d = await page.evaluate(() => { const s = (window as any).__sim; const j = s.junctions.find((x: any) => !x.resolved); return j ? j.z - s.z : 999; });
          if (d < 34 && d > 18) break;
          await page.waitForTimeout(100);
        }
        await page.screenshot({ path: `${DIR}/s-${mode}-${k}-corner.jpg`, type: "jpeg", quality: 85 });
      }
      // the gateway into the next area
      await teleport(page, (k + 1) * 480 - 40);
      await page.waitForTimeout(1800);
      await clearCards(page);
      await page.screenshot({ path: `${DIR}/s-${mode}-${k}-gate.jpg`, type: "jpeg", quality: 85 });
    }
    console.log("ERRORS:", JSON.stringify(errors.slice(0, 5)));
  });
}
