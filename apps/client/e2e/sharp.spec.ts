import { test } from "@playwright/test";
// Sharpness check at a phone's pixel density (ART_QA=1): a gameplay frame at DPR 3.
test.skip(!process.env.ART_QA, "QA only");
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
test("sharp frame", async ({ page }) => {
  test.setTimeout(400_000);
  await page.addInitScript(() => { localStorage.setItem("e2e-hooks", "1"); localStorage.setItem("last-mode", "city"); });
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  await page.evaluate(() => (window as any).__store.updateSettings({ quality: "high" }));
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Start run" }).click();
  await page.waitForFunction(() => (window as any).__sim?.z > 30, null, { timeout: 360_000 });
  await page.evaluate(() => { const s = (window as any).__sim; s.shield = true; s.__tick = s.tick; s.tick = () => {}; });
  await page.waitForTimeout(1500);
  const ratio = await page.evaluate(() => (window as any).__view.renderer.getPixelRatio());
  console.log("pixel ratio", ratio);
  await page.screenshot({ path: "test-results-ui/sharp-city.png" });
});
