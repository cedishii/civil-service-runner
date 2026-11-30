import { expect, test } from "@playwright/test";

// The temple mode is its own playable mode: pick it, run past corners, and finish the run.
test("temple mode: pick the mode, turn at corners, finish the run", async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/GPU stall|ReadPixels|favicon|AudioContext/.test(m.text()) && errors.push(m.text()));
  await page.addInitScript(() => localStorage.setItem("e2e-hooks", "1"));
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  await page.evaluate(() => (window as any).__store.updateSettings({ quality: "low" }));
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("radio", { name: /The Lost Relic/ }).click();
  await expect(page.getByRole("radio", { name: /The Lost Relic/ })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Start run" }).click();
  await page.locator("canvas").waitFor({ timeout: 60_000 });
  // a bot that turns at every corner and keeps a shield up
  await page.evaluate(() =>
    setInterval(() => {
      const s = (window as any).__sim;
      if (!s) return;
      s.shield = true;
      const j = s.junctions.find((k: any) => !k.resolved && !k.turned && k.z - s.z < 12 && k.z - s.z > 0);
      if (j) s.input(j.dir);
    }, 50),
  );
  const mode = await page.evaluate(() => (window as any).__sim.mode);
  expect(mode).toBe("temple");
  let turned = 0;
  for (let i = 0; i < 240 && turned < 1; i++) {
    const c = page.locator(".qcard");
    if (await c.isVisible()) {
      const b = c.locator("button.choice").first();
      if (await b.isVisible()) await b.click();
      else await c.getByRole("button", { name: "I don't know" }).click();
      await c.getByRole("button", { name: "Continue" }).click();
    }
    turned = await page.evaluate(() => (window as any).__sim.junctions.filter((k: any) => k.turned && k.resolved).length);
    await page.waitForTimeout(250);
  }
  expect(turned).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as any).__sim.state)).not.toBe("crashed");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "End run" }).click();
  await expect(page.getByText("Run complete")).toBeVisible();
  expect(errors).toEqual([]);
});
