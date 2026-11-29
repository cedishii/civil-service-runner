import { test } from "@playwright/test";

// Visual QA frames for the ruins mode (run with ART_QA=1).
const DIR = process.env.ART_QA_DIR ?? "test-results/art";
test.skip(!process.env.ART_QA, "visual QA only");
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

test("temple art frames", async ({ page }) => {
  test.setTimeout(600_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.addInitScript(() => { localStorage.setItem("e2e-hooks", "1"); localStorage.setItem("last-mode", "temple"); });
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.screenshot({ path: `${DIR}/t00-modes.jpg`, type: "jpeg", quality: 85 });
  await page.getByRole("button", { name: "Start run" }).click();
  await page.locator("canvas").waitFor({ timeout: 60_000 });
  await page.evaluate(() => setInterval(() => {
    const s = (window as any).__sim; if (!s) return; s.shield = true;
    const j = s.junctions.find((k: any) => !k.resolved && !k.turned && k.z - s.z < 6 && k.z - s.z > 0);
    if (j) s.input(j.dir);
  }, 40));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${DIR}/t01-start.jpg`, type: "jpeg", quality: 85 });
  // freeze frames from inside the page (CPU screenshots are slower than the moves)
  const freezeWhen = async (intent: string, cond: string, label: string) => {
    await page.evaluate(([cond]) => {
      const s = (window as any).__sim;
      const orig = s.update.bind(s);
      (window as any).__frozen = 0;
      (window as any).__thaw = () => { s.update = orig; };
      s.update = (dt: number) => { orig(dt); if (new Function("s", `return ${cond}`)(s)) { (window as any).__frozen = s.y; s.update = () => {}; } };
    }, [cond]);
    for (let k = 0; k < 10 && !(await page.evaluate(() => (window as any).__frozen !== 0 || (window as any).__sim.update.length === 0)); k++) {
      await page.evaluate((i) => (window as any).__sim.input(i), intent);
      await page.waitForTimeout(1500);
    }
    await page.waitForTimeout(500);
    console.log(label, await page.evaluate(() => (window as any).__frozen));
  };
  await freezeWhen("jump", "s.y > 1.8", "APEX");
  await page.screenshot({ path: `${DIR}/t02-jump.jpg`, type: "jpeg", quality: 85 });
  await page.evaluate(() => (window as any).__thaw());
  await page.waitForTimeout(1500);
  await freezeWhen("slide", "s.sliding && s.slideT > 0.3", "SLIDE");
  await page.screenshot({ path: `${DIR}/t03-slide.jpg`, type: "jpeg", quality: 85 });
  await page.evaluate(() => (window as any).__thaw());
  let corner = 0, after = 0;
  for (let i = 0; i < 600 && (corner < 1 || after < 1); i++) {
    const c = page.locator(".qcard");
    if (await c.isVisible()) { const b = c.locator("button.choice").first(); if (await b.isVisible()) await b.click(); else await c.getByRole("button", { name: "I don't know" }).click(); await c.getByRole("button", { name: "Continue" }).click(); }
    const d = await page.evaluate(() => { const s = (window as any).__sim; const j = s.junctions.find((k: any) => !k.resolved); return { ahead: j ? j.z - s.z : 999, done: s.junctions.filter((k: any) => k.resolved).length }; });
    if (!corner && d.ahead < 30 && d.ahead > 8) { await page.screenshot({ path: `${DIR}/t04-corner-ahead.jpg`, type: "jpeg", quality: 85 }); corner = 1; }
    if (corner && !after && d.done > 0) { await page.waitForTimeout(400); await page.screenshot({ path: `${DIR}/t05-after-turn.jpg`, type: "jpeg", quality: 85 }); after = 1; }
    await page.waitForTimeout(100);
  }
  // pursuers close behind after a stumble
  await page.evaluate(() => { (window as any).__sim.chaser = 1; });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${DIR}/t06-pursuers.jpg`, type: "jpeg", quality: 85 });
  console.log("ERRORS:", JSON.stringify(errors.slice(0, 5)));
});
