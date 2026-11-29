import { test } from "@playwright/test";

// Visual QA of the lobby and the character's idle activities (run with ART_QA=1).
const DIR = process.env.ART_QA_DIR ?? "test-results/art";
test.skip(!process.env.ART_QA, "visual QA only");
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

test("lobby frames", async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/");
  await page.locator(".lobby-canvas.ready").waitFor({ timeout: 90_000 });
  for (let i = 0; i < 2; i++) {
    await page.waitForTimeout(i === 0 ? 1200 : 3500);
    await page.screenshot({ path: `${DIR}/lobby-${i}.jpg`, type: "jpeg", quality: 85 });
  }
  await page.getByRole("button", { name: /START/ }).click({ force: true }); // it gently pulses, so never "stable"
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${DIR}/lobby-picker.jpg`, type: "jpeg", quality: 85 });
  console.log("ERRORS:", JSON.stringify(errors.slice(0, 5)));
});
