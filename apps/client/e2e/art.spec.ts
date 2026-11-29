import { test } from "@playwright/test";

// Visual QA frames for the art pass (not part of the regular suite: run with ART_QA=1).
const DIR = process.env.ART_QA_DIR ?? "test-results/art";
test.skip(!process.env.ART_QA, "visual QA only");
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

test("art frames", async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.addInitScript(() => localStorage.setItem("e2e-hooks", "1"));
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByLabel("Reviewer").selectOption("bundled-cse");
  await page.getByRole("button", { name: "Start run" }).click();
  await page.screenshot({ path: `${DIR}/00-loading.jpg`, type: "jpeg", quality: 85 });
  await page.locator("canvas").waitFor({ timeout: 60_000 });
  await page.evaluate(() => setInterval(() => { const s = (window as any).__sim; if (s) s.shield = true; }, 30));
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${DIR}/01-start.jpg`, type: "jpeg", quality: 85 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${DIR}/02-running.jpg`, type: "jpeg", quality: 85 });
  await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${DIR}/03-jump.jpg`, type: "jpeg", quality: 85 });
  await page.waitForTimeout(700);
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${DIR}/04-slide.jpg`, type: "jpeg", quality: 85 });
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(80);
  await page.screenshot({ path: `${DIR}/05-lanechange.jpg`, type: "jpeg", quality: 85 });
  let shots = 0;
  for (let i = 0; i < 140 && shots < 2; i++) {
    if (await page.locator(".banner").isVisible()) { await page.waitForTimeout(700); await page.screenshot({ path: `${DIR}/06-gate-${shots}.jpg`, type: "jpeg", quality: 85 }); shots++; await page.waitForTimeout(2500); }
    const c = page.locator(".qcard");
    if (await c.isVisible()) { const b = c.locator("button.choice").first(); if (await b.isVisible()) await b.click(); else await c.getByRole("button", { name: "I don't know" }).click(); await c.getByRole("button", { name: "Continue" }).click(); }
    if (i === 60) await page.screenshot({ path: `${DIR}/07-midrun.jpg`, type: "jpeg", quality: 85 });
    await page.waitForTimeout(250);
  }
  await page.evaluate(() => { const s = (window as any).__sim; s.shield = false; });
  await page.screenshot({ path: `${DIR}/08-late.jpg`, type: "jpeg", quality: 85 });
  console.log("ERRORS:", JSON.stringify(errors.slice(0, 5)));
});
