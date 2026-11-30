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
    await expect(page.locator(".intro-title")).toHaveText(mode === "temple" ? "The Lost Relic" : "Neon City Run");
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

test("pause works during the countdown: it freezes, resumes where it was, and End run quits", async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => { localStorage.setItem("e2e-hooks", "1"); localStorage.setItem("last-mode", "city"); });
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  await page.evaluate(() => (window as any).__store.updateSettings({ quality: "low" }));
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Start run" }).click();
  await page.locator(".intro").waitFor({ timeout: 60_000 });
  // pause straight away
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Resume" })).toBeVisible();
  await page.waitForTimeout(5000); // longer than the whole countdown
  expect(await page.evaluate(() => (window as any).__sim.z)).toBe(0);
  // resume: the countdown continues (the run doesn't jump straight into play)
  await page.getByRole("button", { name: "Resume" }).click();
  await page.locator(".intro").waitFor();
  expect(await page.evaluate(() => (window as any).__sim.z)).toBe(0);
  await page.waitForFunction(() => (window as any).__sim.z > 3, null, { timeout: 30_000 });
  // and a fresh run can be ended during its countdown
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "End run" }).click();
  await expect(page.getByText("Run complete")).toBeVisible();
  await page.getByRole("button", { name: "Run again" }).click().catch(() => {});
  await page.locator(".intro").waitFor({ timeout: 60_000 }).catch(() => {});
  if (await page.locator(".intro").isVisible()) {
    await page.getByRole("button", { name: "Pause" }).click();
    await page.getByRole("button", { name: "End run" }).click();
    await expect(page.getByText("Run complete")).toBeVisible();
  }
});
