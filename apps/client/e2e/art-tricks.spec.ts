import { test, type Page } from "@playwright/test";

// Visual QA of jump/slide tricks and the board stance (run with ART_QA=1).
const DIR = process.env.ART_QA_DIR ?? "test-results/art";
test.skip(!process.env.ART_QA, "visual QA only");
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

async function freezeAfter(page: Page, intent: string, cond: string, label: string) {
  await page.evaluate(([intent, cond]) => {
    const s = (window as any).__sim;
    const orig = s.update.bind(s);
    (window as any).__thaw = () => { s.update = orig; };
    let fired = false;
    s.update = (dt: number) => { orig(dt); if (fired && new Function("s", `return ${cond}`)(s)) { s.update = () => {}; (window as any).__frozen = true; } };
    (window as any).__frozen = false;
    s.entities = s.entities.filter((e: any) => !["low", "high", "wall", "cart", "train"].includes(e.kind));
    s.input(intent);
    fired = true;
  }, [intent, cond]);
  await page.waitForFunction(() => (window as any).__frozen, null, { timeout: 20_000 }).catch(() => {});
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${DIR}/trick-${label}.jpg`, type: "jpeg", quality: 85 });
  await page.evaluate(() => (window as any).__thaw());
  await page.waitForTimeout(1200);
}

test("tricks", async ({ page }) => {
  test.setTimeout(600_000);
  await page.addInitScript(() => { localStorage.setItem("e2e-hooks", "1"); localStorage.setItem("last-mode", "city"); });
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Start run" }).click();
  await page.locator("canvas").waitFor({ timeout: 90_000 });
  await page.waitForFunction(() => (window as any).__sim?.z > 3, null, { timeout: 120_000 });
  await page.evaluate(() => setInterval(() => { const s = (window as any).__sim; if (s) { s.shield = true; s.encounters = []; } }, 50));
  for (let i = 0; i < 4; i++) await freezeAfter(page, "jump", "s.y > 1.6", `jump-${i}`);
  for (let i = 0; i < 3; i++) await freezeAfter(page, "slide", "s.sliding && s.slideT > 0.3", `slide-${i}`);
  await freezeAfter(page, "board", "s.boardActive", "board");
});
