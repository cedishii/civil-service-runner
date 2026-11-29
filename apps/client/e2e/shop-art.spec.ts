import { test } from "@playwright/test";
test.skip(!process.env.ART_QA, "visual QA only");
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
test("shop frames", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Daily goal").waitFor();
  await page.getByRole("button", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Shop" }).click();
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${process.env.ART_QA_DIR}/shop-chars.jpg`, type: "jpeg", quality: 85 });
  await page.getByRole("tab", { name: "Boards" }).click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${process.env.ART_QA_DIR}/shop-boards.jpg`, type: "jpeg", quality: 85 });
});
