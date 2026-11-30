import { test, type Page } from "@playwright/test";

// Produces docs/screenshots/*.jpg on a phone-sized screen. Run: npx playwright test screenshots
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const shot = (page: Page, name: string) => page.screenshot({ path: `docs/screenshots/${name}.jpg`, type: "jpeg", quality: 82 });

test("capture screenshots", async ({ page }) => {
  test.setTimeout(900_000);
  await page.addInitScript(() => localStorage.setItem("e2e-hooks", "1"));
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  // demo state: some quills and a few days of answers
  await page.evaluate(async () => {
    const s = (window as any).__store;
    await s.updateProfile({ quills: 2400, xp: 2600, bestDistance: 1340 });
    await s.updateSettings({ quality: "medium" });
    const pool = s.activePool("bundled-cse");
    for (let i = 0; i < 160; i++) {
      const q = pool[(i * 37) % pool.length];
      const correct = (i * 13) % 10 < (q.topicPath[1] === "Numerical Ability" ? 4 : 8);
      await s.recordAnswer({ question: q, input: { kind: "choice", choiceIds: [correct ? q.answer.choiceIds[0] : "zz"] }, correct, responseMs: 6000, mode: "practice", choicesCount: 4, timeAllowanceMs: null });
    }
  });
  await page.reload();
  await page.getByText("Daily goal").waitFor();
  await page.locator(".lobby-canvas.ready").waitFor({ timeout: 120_000 });
  await page.waitForTimeout(2500);
  await shot(page, "01-home");

  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByLabel("Reviewer").selectOption("bundled-cse");
  await shot(page, "02-play");

  // the run: keep a shield so it reaches the questions
  await page.getByRole("button", { name: "Start run" }).click();
  await page.locator("canvas").waitFor();
  await page.evaluate(() => setInterval(() => { const s = (window as any).__sim; if (s) s.shield = true; }, 30));
  await page.waitForTimeout(2500);
  await page.keyboard.press("KeyB"); // ride the board
  await page.waitForTimeout(600);
  await shot(page, "03-run-board");
  let gate = false, card = false;
  for (let i = 0; i < 140 && !(gate && card); i++) {
    if (!gate && (await page.locator(".banner").isVisible())) { await page.waitForTimeout(500); await shot(page, "04-run-answer-gate"); gate = true; }
    const c = page.locator(".qcard");
    if (await c.isVisible()) {
      if (!card) { await shot(page, "05-run-checkpoint"); }
      const choice = c.locator("button.choice").first();
      if (await choice.isVisible()) await choice.click(); else await c.getByRole("button", { name: "I don't know" }).click();
      if (!card) { await page.waitForTimeout(300); await shot(page, "06-run-feedback"); card = true; }
      await c.getByRole("button", { name: "Continue" }).click();
    }
    await page.waitForTimeout(250);
  }
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "End run" }).click();
  await page.getByText("Run complete").waitFor();
  await shot(page, "07-results");
  await page.getByRole("button", { name: "Home" }).click();

  // a calm-mode run shows the checkpoint card (every question pauses the run)
  await page.evaluate(() => (window as any).__store.updateSettings({ calmMode: true }));
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByLabel("Reviewer").selectOption("bundled-cse");
  await page.getByRole("button", { name: "Start run" }).click();
  await page.evaluate(() => setInterval(() => { const s = (window as any).__sim; if (s) s.shield = true; }, 30));
  const qc = page.locator(".qcard");
  // slow CPU rendering can take a long time to reach the first checkpoint: keep the old shots then
  if (await qc.waitFor({ timeout: 60_000 }).then(() => true, () => false)) {
    await page.waitForTimeout(400);
    await shot(page, "05-run-checkpoint");
    const ch = qc.locator("button.choice").nth(1);
    if (await ch.isVisible()) await ch.click(); else await qc.getByRole("button", { name: "I don't know" }).click();
    await page.waitForTimeout(400);
    await shot(page, "06-run-feedback");
    await qc.getByRole("button", { name: "Continue" }).click();
  }
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "End run" }).click();
  await page.getByRole("button", { name: "Home" }).click();
  await page.evaluate(() => (window as any).__store.updateSettings({ calmMode: false }));
  await shot(page, "01-home");

  await page.getByRole("button", { name: "Progress" }).click();
  await page.getByLabel("Reviewer").selectOption("bundled-cse");
  await shot(page, "08-progress");

  await page.getByRole("button", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Shop" }).click();
  await page.waitForTimeout(800);
  await shot(page, "09-shop-characters");
  await page.getByRole("tab", { name: "Boards" }).click();
  await page.getByRole("button", { name: "Ink Skimmer" }).click();
  await page.waitForTimeout(800);
  await shot(page, "10-shop-boards");
  await page.getByRole("tab", { name: "Upgrades" }).click();
  await shot(page, "11-shop-upgrades");
  await page.getByRole("tab", { name: "Boosts" }).click();
  await shot(page, "11b-shop-boosts");
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: /unlocked/ }).click();
  await page.waitForTimeout(500);
  await shot(page, "11c-achievements");
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Reviewers" }).click();
  await page.getByText("Civil Service Exam (community set)").click();
  await shot(page, "12-reviewer");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByLabel("Reviewer").selectOption("bundled-cse");
  await page.getByRole("button", { name: "Professional", exact: true }).click();
  await page.locator("button.choice").first().click();
  await shot(page, "13-mock-exam");
});
