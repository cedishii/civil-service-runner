import { test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

// Visual QA of the v0.16 gameplay pieces (ART_QA=1): the answer gate in the world (question billboard
// and answer signs), the power-up pickups, the runner's power-up auras, hearts and the dash.
const DIR = process.env.ART_QA_DIR ?? "test-results-gameplay";
test.skip(!process.env.ART_QA, "visual QA only");
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });

async function start(page: Page, mode: "city" | "temple" = "city") {
  page.on("pageerror", (e) => console.log("PAGEERROR", e.message, (e.stack ?? "").slice(0, 400)));
  page.on("console", (m) => m.type() === "error" && console.log("CONSOLE", m.text().slice(0, 300)));
  await page.addInitScript((mode) => { localStorage.setItem("e2e-hooks", "1"); localStorage.setItem("last-mode", mode); localStorage.setItem("quiz-pace", "hard"); }, mode);
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Start run" }).click();
  await page.waitForFunction(() => (window as any).__sim?.z > 3, null, { timeout: 240_000 });
}
/** stops the simulation (the view keeps drawing) */
const freeze = (page: Page) => page.evaluate(() => { const s = (window as any).__sim; s.__update ??= s.update; s.update = () => {}; });
const thaw = (page: Page) => page.evaluate(() => { const s = (window as any).__sim; if (s.__update) s.update = s.__update; });
const shot = async (page: Page, name: string, wait = 2500) => {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${DIR}/${name}.jpg`, type: "jpeg", quality: 85 });
};

test("gates, pickups, auras, hearts and the dash", async ({ page }) => {
  test.setTimeout(900_000);
  mkdirSync(DIR, { recursive: true });
  await start(page);
  await freeze(page);
  // a clear stretch with one of each pickup in view
  await page.evaluate(() => {
    const s = (window as any).__sim;
    s.entities = [];
    s.encounters = [];
    const z = s.z;
    s.entities.push({ id: 90001, kind: "magnet", lane: 0, z: z + 9, y: 0.8 }, { id: 90002, kind: "shield", lane: 1, z: z + 13, y: 0.8 }, { id: 90003, kind: "double", lane: 2, z: z + 17, y: 0.8 }, { id: 90004, kind: "heart", lane: 1, z: z + 24, y: 0.8 });
    for (let i = 0; i < 6; i++) s.entities.push({ id: 90010 + i, kind: "quill", lane: 2, z: z + 26 + i * 2.5 });
  });
  await shot(page, "1-pickups");
  // the runner with every aura on, the dash, two hearts left and a ×3 multiplier
  await page.evaluate(() => {
    const s = (window as any).__sim;
    s.entities = s.entities.filter((e: any) => e.kind === "quill");
    s.shield = true;
    s.magnetT = 7;
    s.doubleT = 4;
    s.hearts = 2;
    s.multiplier = 3;
  });
  await shot(page, "2-auras-hud");
  await page.evaluate(() => { const s = (window as any).__sim; s.shield = false; s.magnetT = 0; s.doubleT = 0; s.boostT = 1.4; });
  await shot(page, "3-dash");
  // an answer gate: far, mid and close
  await page.evaluate(() => {
    const s = (window as any).__sim;
    s.boostT = 0;
    s.entities = [];
    s.encounters = [];
    s.nextEncounterZ = s.z + 5000;
    const enc = s.makeGate("gate", s.z + 70, true) ?? s.makeGate("gate", s.z + 70);
    s.encounters.push(enc);
    (window as any).__enc = enc;
  });
  await thaw(page);
  for (const [d, name] of [[60, "4-gate-far"], [32, "5-gate-mid"], [14, "6-gate-close"]] as const) {
    await page.waitForFunction((d) => { const s = (window as any).__sim; return (window as any).__enc.z - s.z <= d; }, d, { timeout: 240_000, polling: 30 });
    await freeze(page);
    await shot(page, name, 1800);
    await thaw(page);
  }
  // through the gate: the sign breaks loose, the right answer turns green
  await page.waitForFunction(() => (window as any).__enc.resolved, null, { timeout: 240_000, polling: 30 });
  await page.waitForTimeout(250);
  await freeze(page);
  console.log("gate", JSON.stringify(await page.evaluate(() => {
    const s = (window as any).__sim, enc = (window as any).__enc, v = (window as any).__view;
    const ent = s.entities.find((e: any) => e.encounterId === enc.id);
    let signs: any[] = [];
    const m = ent && v.meshes.get(ent.id);
    m?.traverse((o: any) => o.userData.signs && (signs = o.userData.signs.map((x: any) => ({ lane: x.lane, broken: x.broken > 0 }))));
    return { lane: s.lane, correct: enc.feedback?.correct, key: enc.feedback?.correctAnswerText, choices: enc.choicesByLane.map((c: any) => c?.text), found: !!m, signs };
  })));
  await shot(page, "7-gate-through", 1500);
  await thaw(page);
  // a crash costs a heart
  await page.evaluate(() => { const s = (window as any).__sim; s.entities.push({ id: 91000, kind: "wall", lane: s.lane, z: s.z + 6 }); });
  await page.waitForFunction(() => (window as any).__sim.hearts < 3 || (window as any).__sim.state !== "running", null, { timeout: 240_000, polling: 30 });
  await freeze(page);
  await shot(page, "8-hit", 600);
  console.log("state", JSON.stringify(await page.evaluate(() => { const s = (window as any).__sim; return { hearts: s.hearts, state: s.state, mult: s.multiplier }; })));
});
