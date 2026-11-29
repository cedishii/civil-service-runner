import { expect, test } from "@playwright/test";

// The run starts with a short intro and 3, 2, 1, GO!: nothing moves and input is ignored until GO.
for (const mode of ["city", "temple"] as const) {
  test(`countdown gates the start (${mode})`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.addInitScript((m) => { localStorage.setItem("e2e-hooks", "1"); localStorage.setItem("last-mode", m); }, mode);
    await page.goto("/");
    await page.getByText("Daily goal").waitFor();
    await page.evaluate(() => (window as any).__store.updateSettings({ quality: "low" }));
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await page.getByRole("button", { name: "Start run" }).click();
    await page.locator(".intro").waitFor({ timeout: 60_000 });
    await expect(page.locator(".intro-title")).toHaveText(mode === "temple" ? "Ruins Run" : "Sky Town Dash");
    if (process.env.ART_QA_DIR) await page.screenshot({ path: `${process.env.ART_QA_DIR}/count-${mode}-banner.jpg`, type: "jpeg", quality: 85 });
    // try to move during the countdown
    for (const k of ["ArrowLeft", "ArrowUp", "ArrowRight"]) await page.keyboard.press(k);
    await page.locator(".intro-count").waitFor();
    if (process.env.ART_QA_DIR) await page.screenshot({ path: `${process.env.ART_QA_DIR}/count-${mode}-number.jpg`, type: "jpeg", quality: 85 });
    const before = await page.evaluate(() => { const s = (window as any).__sim; return { z: s.z, lane: s.lane, jumping: s.jumping }; });
    expect(before.z).toBe(0);
    expect(before.lane).toBe(1);
    expect(before.jumping).toBe(false);
    // the GO burst is brief; under load we may not catch it, so the real check is that the run starts
    if (await page.locator(".intro-count.go").waitFor({ timeout: 8_000 }).then(() => true, () => false))
      if (process.env.ART_QA_DIR) await page.screenshot({ path: `${process.env.ART_QA_DIR}/count-${mode}-go.jpg`, type: "jpeg", quality: 85 });
    await page.waitForFunction(() => (window as any).__sim.z > 3, null, { timeout: 30_000 });
    await expect(page.locator(".intro")).toHaveCount(0, { timeout: 10_000 });
  });
}
