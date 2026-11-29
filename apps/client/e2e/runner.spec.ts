import { expect, test } from "@playwright/test";

test("the runner starts, renders WebGL, responds to keys and ends with results", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/");
  await page.getByRole("button", { name: "Run" }).click();
  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(1500);
  for (const k of ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"]) {
    await page.keyboard.press(k);
    await page.waitForTimeout(200);
  }
  await expect(page.getByText(/\d+ m/).first()).toBeVisible();
  await page.screenshot({ path: "apps/client/e2e/__screens__/runner.png" });
  await page.keyboard.press("Escape");
  await expect(page.getByText("Paused")).toBeVisible();
  await page.getByRole("button", { name: "End run" }).click();
  await expect(page.getByText("Last run")).toBeVisible();
  expect(errors.filter((e) => !/GPU stall|ReadPixels/.test(e))).toEqual([]);
});
