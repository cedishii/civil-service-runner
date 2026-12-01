import { test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

// Visual QA of the runner collection (ART_QA=1): the shop's grid and previews with each runner's
// gesture, and a humanoid runner in a run (sprint, jump, slide, crash).
const DIR = process.env.ART_QA_DIR ?? "test-results-characters";
test.skip(!process.env.ART_QA, "visual QA only");
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });

const errors = (page: Page) => page.on("pageerror", (e) => console.log("PAGEERROR", e.message, (e.stack ?? "").slice(0, 300)));

test("the shop: grid and previews", async ({ page }) => {
  test.setTimeout(600_000);
  mkdirSync(DIR, { recursive: true });
  errors(page);
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Shop" }).click();
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${DIR}/shop-1-kate.jpg`, type: "jpeg", quality: 85 });
  for (const name of ["Jen", "Captain Cool", "Dino Kid", "Astronaut", "Hugo", "Olivia"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await page.waitForTimeout(name === "Jen" ? 2500 : 1300); // catch the gesture mid-way
    await page.locator(".gx-hero").screenshot({ path: `${DIR}/shop-preview-${name.replace(/\s/g, "")}.jpg`, type: "jpeg", quality: 85 });
  }
  await page.evaluate(() => window.scrollTo(0, 700));
  await page.locator(".gx-grid").scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${DIR}/shop-2-grid.jpg`, type: "jpeg", quality: 85, fullPage: true });
});

test("a humanoid runner in a run", async ({ page }) => {
  test.setTimeout(900_000);
  mkdirSync(DIR, { recursive: true });
  errors(page);
  await page.addInitScript(() => { localStorage.setItem("e2e-hooks", "1"); localStorage.setItem("last-mode", "city"); });
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Start run" }).click();
  await page.waitForFunction(() => (window as any).__sim?.z > 3, null, { timeout: 240_000 });
  await page.evaluate(() => setInterval(() => { const s = (window as any).__sim; s.shield = true; s.entities = s.entities.filter((e: any) => !["low", "high", "wall", "cart", "train", "minor"].includes(e.kind)); }, 50));
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${DIR}/run-1-sprint.jpg`, type: "jpeg", quality: 85 });
  await page.evaluate(() => (window as any).__sim.input("jump"));
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${DIR}/run-2-jump.jpg`, type: "jpeg", quality: 85 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => (window as any).__sim.input("slide"));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/run-3-slide.jpg`, type: "jpeg", quality: 85 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => (window as any).__sim.input("left"));
  await page.waitForTimeout(120);
  await page.screenshot({ path: `${DIR}/run-4-lane.jpg`, type: "jpeg", quality: 85 });
});
