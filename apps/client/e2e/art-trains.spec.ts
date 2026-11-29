import { test, type Page } from "@playwright/test";

// Visual QA of the long trains in each town area (run with ART_QA=1).
const DIR = process.env.ART_QA_DIR ?? "test-results/art";
test.skip(!process.env.ART_QA, "visual QA only");
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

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

test("trains", async ({ page }) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.addInitScript(() => { localStorage.setItem("e2e-hooks", "1"); localStorage.setItem("last-mode", "city"); });
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Start run" }).click();
  await page.locator("canvas").waitFor({ timeout: 60_000 });
  await page.evaluate(() => setInterval(() => { const s = (window as any).__sim; if (s) s.shield = true; }, 40));
  await page.waitForFunction(() => (window as any).__sim?.state === "running", null, { timeout: 30_000 }).catch(() => {});
  for (let k = 0; k < 3; k++) {
    await page.evaluate((k) => {
      const s = (window as any).__sim;
      const z = k * 480 + 150;
      s.entities = [];
      s.encounters = [];
      s.z = z;
      s.distance = z;
      s.track.cursor = z + 80;
      s.nextEncounterZ = z + 600;
      // a pair of trains forcing the middle lane, coins down the middle, an oncoming train beyond
      s.entities.push({ id: 90000 + k * 10, kind: "train", lane: 0, z: z + 34, len: 34 });
      s.entities.push({ id: 90001 + k * 10, kind: "train", lane: 2, z: z + 40, len: 30 });
      s.entities.push({ id: 90002 + k * 10, kind: "train", lane: 1, z: z + 95, len: 22, vz: -0.01 });
      for (let i = 0; i < 8; i++) s.entities.push({ id: 90100 + k * 20 + i, kind: "quill", lane: 1, z: z + 14 + i * 3 });
    }, k);
    await clearCards(page);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${DIR}/train-${k}.jpg`, type: "jpeg", quality: 85 });
  }
  console.log("ERRORS:", JSON.stringify(errors.slice(0, 5)));
});
