import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

// The question panel stays on screen for the whole approach to its gate (it used to minimise itself
// after 3.5-7 s), and the approach gives real reading time. Also records how long it was visible.
test("the gate question stays up until its gate, with time to read", async ({ page }) => {
  test.setTimeout(240_000);
  await page.addInitScript(() => { localStorage.setItem("e2e-hooks", "1"); localStorage.setItem("last-mode", "city"); });
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Start run" }).click();
  await page.waitForFunction(() => (window as any).__sim?.z > 3, null, { timeout: 90_000 });
  // stay alive, and ask for an encounter right away until a gate comes up
  await page.evaluate(() => setInterval(() => {
    const s = (window as any).__sim;
    s.shield = true;
    s.entities = s.entities.filter((e: any) => !["low", "high", "wall", "cart", "train", "minor"].includes(e.kind));
    if (!s.encounters.some((e: any) => !e.resolved)) s.nextEncounterZ = s.track.cursor;
  }, 50));
  const panel = page.locator(".gate-panel");
  // checkpoints and doors can come first: answer their cards until a gate shows up
  for (let i = 0; i < 240 && !(await panel.isVisible()); i++) {
    const card = page.locator(".qcard");
    if (await card.isVisible()) {
      const choice = card.locator("button.choice").first();
      if (await choice.isVisible()) await choice.click({ force: true });
      else await card.getByRole("button", { name: "I don't know" }).click({ force: true }).catch(() => {});
      await card.getByRole("button", { name: "Continue" }).click({ force: true }).catch(() => {});
    }
    await page.waitForTimeout(500);
  }
  await panel.waitFor({ timeout: 10_000 });
  const shownAt = Date.now();
  mkdirSync("test-results/art", { recursive: true });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "test-results/art/gate-panel.jpg", type: "jpeg", quality: 80 });
  // past the old auto-minimise time, it is still fully open
  await page.waitForTimeout(6000);
  await expect(panel).toBeVisible();
  await expect(page.locator(".gate-chip")).toHaveCount(0);
  // it closes only when the gate is passed
  await panel.waitFor({ state: "detached", timeout: 60_000 });
  const visibleSecs = (Date.now() - shownAt) / 1000;
  console.log("question visible for", visibleSecs.toFixed(1), "s");
  expect(visibleSecs).toBeGreaterThan(7.5);
});
