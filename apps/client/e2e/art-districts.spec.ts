import { test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

// Visual QA and gameplay recordings of the districts (ART_QA=1): tours every district from its
// entrance, rides the flat roofs of the modern trains, and records the whole session as video.
const DIR = process.env.ART_QA_DIR ?? "test-results-districts";
test.skip(!process.env.ART_QA, "visual QA only");
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, video: { mode: "on", size: { width: 390, height: 844 } } });

async function start(page: Page) {
  await page.addInitScript(() => { localStorage.setItem("e2e-hooks", "1"); localStorage.setItem("last-mode", "city"); });
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Start run" }).click();
  await page.waitForFunction(() => (window as any).__sim?.z > 3, null, { timeout: 240_000 });
  await page.evaluate(() => setInterval(() => { const s = (window as any).__sim; if (s) { s.shield = true; if (s.state === "question") s.encounters?.forEach((e: any) => (e.resolved = true)); } }, 30));
}
/** jumps to just before the first entrance of a district, with clear track ahead */
async function goTo(page: Page, district: string, before = 70) {
  return page.evaluate(([d, before]) => {
    const s = (window as any).__sim;
    let z = 520;
    while (s.districtAt(z + 1) !== d && z < 520 * 12) z += 520;
    const at = z - (before as number);
    s.entities = [];
    s.encounters = [];
    s.stages = s.stages.filter((st: any) => st.z1 < at);
    s.z = at;
    s.distance = at;
    s.track.cursor = at + 30;
    s.track.lastBlockerEnd = s.track.lastActionZ = at;
    s.nextEncounterZ = at + 2000;
    s.nextStageZ = at + 2000;
    return z;
  }, [district, before] as const);
}
const waitZ = (page: Page, z: number) => page.waitForFunction((z) => (window as any).__sim.z >= z, z, { timeout: 240_000, polling: 50 });

test("district tour", async ({ page }) => {
  test.setTimeout(1_500_000);
  mkdirSync(DIR, { recursive: true });
  await start(page);
  for (const d of ["chinatown", "yards", "downtown", "rail"]) {
    const edge = await goTo(page, d);
    await waitZ(page, edge - 40);
    await page.screenshot({ path: `${DIR}/${d}-1-approach.jpg`, type: "jpeg", quality: 80 });
    await waitZ(page, edge + 10);
    await page.screenshot({ path: `${DIR}/${d}-2-entrance.jpg`, type: "jpeg", quality: 80 });
    await waitZ(page, edge + 120);
    await page.screenshot({ path: `${DIR}/${d}-3-inside.jpg`, type: "jpeg", quality: 80 });
  }
});

test("flat roofs: train-top in two districts", async ({ page }) => {
  test.setTimeout(1_500_000);
  mkdirSync(DIR, { recursive: true });
  await start(page);
  for (const d of ["rail", "yards"]) {
    const edge = await goTo(page, d, -60);
    void edge;
    await page.evaluate(() => {
      const s = (window as any).__sim;
      s.stageNow("trainTop");
      const main = s.entities.find((e: any) => e.kind === "ramp").lane;
      const go = () => { if (s.lane !== main) { s.input(main < s.lane ? "left" : "right"); setTimeout(go, 250); } };
      go();
      (window as any).__pilot ??= setInterval(() => {
        const v = s.speed;
        if (s.base > 3 && !s.jumping && !s.falling) for (let k = 1; k < 0.35 * v + 1; k += 0.5) if (s.surfaceAt(s.z + k) < s.base - 0.05) { if (s.surfaceAt(s.z + k + 5) > 3 && k > 0.35 * v - 1.5) s.input("jump"); break; }
        const near = s.entities.filter((e: any) => !e.collected && (e.base ?? 0) > 3 && (e.lane === s.lane || e.kind === "high") && e.z - s.z > 0 && e.z - s.z < v * 1.2 + 4).sort((a: any, b: any) => a.z - b.z)[0];
        if (near) { const dd = near.z - s.z; if (near.kind === "low" && !s.jumping && dd < 0.35 * v + 0.6) s.input("jump"); if (near.kind === "high" && !s.sliding && dd < 0.3 * v + 0.5) s.input("slide"); }
      }, 30);
    });
    const z0 = await page.evaluate(() => (window as any).__sim.stages.at(-1).z0);
    await waitZ(page, z0 + 25);
    await page.screenshot({ path: `${DIR}/roof-${d}-1.jpg`, type: "jpeg", quality: 85 });
    await waitZ(page, z0 + 60);
    const r = await page.evaluate(() => { const s = (window as any).__sim; return { y: s.y, base: s.base }; });
    console.log(d, "on the roof: runner height", r.y.toFixed(2), "surface", r.base.toFixed(2));
    await page.screenshot({ path: `${DIR}/roof-${d}-2.jpg`, type: "jpeg", quality: 85 });
  }
});
