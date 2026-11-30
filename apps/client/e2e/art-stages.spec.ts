import { test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

// Visual QA of the stage sections (ART_QA=1): forces a train-top section and an underground section
// right ahead of the runner, pilots through them, and photographs each moment of the sequence.
const DIR = process.env.ART_QA_DIR ?? "test-results-stages";
test.skip(!process.env.ART_QA, "visual QA only");
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });

async function start(page: Page) {
  await page.addInitScript(() => { localStorage.setItem("e2e-hooks", "1"); localStorage.setItem("last-mode", "city"); });
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Start run" }).click();
  await page.waitForFunction(() => (window as any).__sim?.z > 3, null, { timeout: 240_000 });
}

/** waits until the runner is `dz` metres from the stage start (negative = before it) */
async function at(page: Page, dz: number) {
  await page.waitForFunction((dz) => {
    const s = (window as any).__sim;
    const st = s.stages[s.stages.length - 1];
    return st && s.z - st.z0 >= dz;
  }, dz, { timeout: 240_000, polling: 50 });
}

test("train-top section, start to finish", async ({ page }) => {
  test.setTimeout(900_000);
  mkdirSync(DIR, { recursive: true });
  await start(page);
  await page.evaluate(() => {
    const s = (window as any).__sim;
    s.stageNow("trainTop");
    const ramp = s.entities.find((e: any) => e.kind === "ramp");
    (window as any).__log = [`start z${s.z.toFixed(0)} lane${s.lane} ramp lane${ramp.lane} z${(ramp.z - s.z).toFixed(0)}`];
    s.on((e: any) => (window as any).__log.length < 40 && (window as any).__log.push(`${e.type}@${(s.z - ramp.z).toFixed(1)} L${s.lane} y${s.y.toFixed(1)} b${s.base.toFixed(1)}`));
    const main = ramp.lane;
    // keep steering until the runner is in the ramp's lane
    const go = () => { if (s.lane !== main && s.base < 1) { s.input(main < s.lane ? "left" : "right"); setTimeout(go, 200); } };
    go();
    // a roof pilot: jump gaps and vents, slide under gantries, step round housings
    setInterval(() => {
      s.shield = true;
      const v = s.speed;
      if (s.base > 3 && !s.jumping && !s.falling) {
        for (let k = 1; k < 0.35 * v + 1; k += 0.5)
          if (s.surfaceAt(s.z + k) < s.base - 0.05) {
            if (s.surfaceAt(s.z + k + 5) > 3 && k > 1) s.input("jump"); // headless runs at a few fps: jump as soon as the gap is in range
            break;
          }
      }
      const near = s.entities.filter((e: any) => !e.collected && (e.base ?? 0) > 3 && (e.lane === s.lane || e.kind === "high") && e.z - s.z > 0 && e.z - s.z < v * 1.2 + 4).sort((a: any, b: any) => a.z - b.z)[0];
      if (near) {
        const d = near.z - s.z;
        if (near.kind === "low" && !s.jumping && d < 0.35 * v + 0.6) s.input("jump");
        if (near.kind === "high" && !s.sliding && d < 0.3 * v + 0.5) s.input("slide");
        if (near.kind === "wall" && s.lane === main && d < 0.5 * v + 3) s.input(main === 0 ? "right" : "left");
      } else if (s.lane !== main && s.base > 3 && !s.jumping && !s.entities.some((e: any) => e.kind === "wall" && e.lane === main && e.z - s.z > -3 && e.z - s.z < v * 1.2 + 6)) s.input(main === 0 ? "left" : "right");
    }, 30);
  });
  const shots: [number, string][] = [[-14, "1-approach-ramp"], [4, "2-on-the-ramp"], [16, "3-on-the-roof"], [45, "4-along-the-roofs"], [80, "5-further"], [115, "6-late"]];
  for (const [dz, name] of shots) {
    await at(page, dz);
    await page.screenshot({ path: `${DIR}/train-${name}.jpg`, type: "jpeg", quality: 82 });
  }
  console.log("LOG", JSON.stringify(await page.evaluate(() => (window as any).__log)));
  // the drop back to the track at the end
  await page.waitForFunction(() => { const s = (window as any).__sim; const st = s.stages[s.stages.length - 1]; return s.z > st.z1 - 4; }, null, { timeout: 240_000, polling: 50 });
  await page.screenshot({ path: `${DIR}/train-7-drop.jpg`, type: "jpeg", quality: 82 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${DIR}/train-8-back-on-track.jpg`, type: "jpeg", quality: 82 });
  const r = await page.evaluate(() => { const s = (window as any).__sim; return { state: s.state, base: s.base, z: Math.round(s.z) }; });
  console.log("train-top run ended:", JSON.stringify(r));
});

test("underground section: portal, tunnel, station, exit", async ({ page }) => {
  test.setTimeout(900_000);
  mkdirSync(DIR, { recursive: true });
  await start(page);
  await page.evaluate(() => {
    const s = (window as any).__sim;
    s.stageNow("tunnel");
    setInterval(() => (s.shield = true), 30);
  });
  const len = await page.evaluate(() => { const s = (window as any).__sim; const st = s.stages[s.stages.length - 1]; return st.z1 - st.z0; });
  const shots: [number, string][] = [[-18, "1-approach-portal"], [14, "2-entering"], [40, "3-in-the-tunnel"], [Math.floor(len / 2) - 12, "4-station"], [len - 40, "5-towards-the-exit"], [len - 18, "6-out-into-daylight"]];
  for (const [dz, name] of shots) {
    await at(page, dz);
    await page.screenshot({ path: `${DIR}/tunnel-${name}.jpg`, type: "jpeg", quality: 82 });
  }
});
