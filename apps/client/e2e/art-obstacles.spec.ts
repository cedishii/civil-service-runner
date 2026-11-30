import { test, type Page } from "@playwright/test";

// Visual QA of the obstacle library, debris, pursuers and camera framing in every area of both
// modes (run with ART_QA=1). Lays out each design side by side in front of the runner.
const DIR = process.env.ART_QA_DIR ?? "test-results/art";
test.skip(!process.env.ART_QA, "visual QA only");
// device scale 1: the city scene is too heavy for headless software rendering at 2x
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });

async function startRun(page: Page, mode: "city" | "temple") {
  await page.addInitScript((m) => { localStorage.setItem("e2e-hooks", "1"); localStorage.setItem("last-mode", m); }, mode);
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Start run" }).click();
  await page.locator("canvas").waitFor({ timeout: 60_000 });
  await page.waitForFunction(() => (window as any).__sim?.z > 3, null, { timeout: 240_000 });
}

/** jumps to z with a lineup: debris, then three jump designs, three slide designs, three blocks */
async function lineup(page: Page, z: number, row: "low" | "high" | "wall" | "minor", chaser = 0) {
  await page.evaluate(([z, row, chaser]) => {
    const s = (window as any).__sim;
    s.junctions.forEach((j: any) => { j.turned = true; j.resolved = true; });
    s.encounters = [];
    s.nextEncounterZ = z + 900;
    s.nextJunctionZ = z + 900;
    s.z = z;
    s.track.cursor = z + 200;
    const ids = row === "minor" ? [0, 1, 2] : row === "low" ? [0, 3, 6] : row === "high" ? [9, 12, 15] : [18, 21, 24];
    s.entities = ids.map((id: number, lane: number) => ({ id: 100000 + id + (row === "wall" ? 0 : 0), kind: row, lane, z: z + (row === "minor" ? 7 : 11), len: row === "wall" ? 1.6 : undefined }));
    s.chaser = chaser;
    s.lane = 1; s.x = 0;
  }, [z, row, chaser] as const);
  await page.waitForTimeout(250);
  // freeze the simulation (not "pause", which covers the view) while the view keeps rendering
  await page.evaluate(() => { const s = (window as any).__sim; s.__tick ??= s.tick; s.tick = () => {}; });
  await page.waitForTimeout(600);
}

for (const mode of ["city", "temple"] as const) {
  test(`obstacles ${mode}`, async ({ page }) => {
    test.setTimeout(900_000);
    const errors: string[] = [];
    page.on("pageerror", (e) => { errors.push(e.message); console.log("PAGEERROR", e.message, e.stack?.slice(0, 400)); });
    page.on("console", (m) => m.type() === "error" && console.log("CONSOLE", m.text().slice(0, 300)));
    await startRun(page, mode);
    for (let area = 0; area < 3; area++) {
      for (const row of ["low", "high", "wall", "minor"] as const) {
        await lineup(page, area * 480 + 200, row, row === "minor" ? 0.95 : 0);
        await page.screenshot({ path: `${DIR}/o-${mode}-${area}-${row}.jpg`, type: "jpeg", quality: 82 });
        await page.evaluate(() => { const s = (window as any).__sim; s.entities = []; s.shield = true; s.tick = s.__tick; });
      }
    }
    console.log("ERRORS:", JSON.stringify(errors.slice(0, 5)));
  });
}
