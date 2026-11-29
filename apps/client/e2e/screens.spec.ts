import { expect, test } from "@playwright/test";

test("mock exam, flashcards, assistant, study plan, shop and profile open without errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/GPU stall|ReadPixels|favicon/.test(m.text()) && errors.push(m.text()));
  await page.goto("/");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByLabel("Reviewer").selectOption("bundled-cse");
  await page.getByRole("button", { name: "Professional", exact: true }).click();
  await expect(page.getByText("CSE Professional mock")).toBeVisible();
  await page.locator("button.choice").first().click();
  await page.getByRole("button", { name: "Next →" }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "✕" }).click();

  await page.getByRole("button", { name: "Flashcards" }).click();
  await page.getByRole("button", { name: "Show answer" }).click();
  await page.getByRole("button", { name: "Knew it" }).click();
  await page.getByRole("button", { name: "✕ End" }).click();

  await page.getByRole("button", { name: "Reviewers" }).click();
  await page.getByText("Civil Service Exam (community set)").click();
  await page.getByRole("button", { name: "Assistant" }).click();
  await page.getByPlaceholder(/Explain/).fill("What is RA 6713 about?");
  await page.getByRole("button", { name: "Ask" }).click();
  await expect(page.getByText(/Source:/).first()).toBeVisible();
  await page.getByRole("button", { name: /← Civil Service/ }).click();
  await page.getByRole("button", { name: "Study plan" }).click();
  await expect(page.getByText(/new \+ ~\d+ reviews a day/)).toBeVisible();

  await page.getByRole("button", { name: "Profile" }).click();
  await expect(page.getByText("Achievements")).toBeVisible();
  await page.getByRole("button", { name: "Shop" }).click();
  await expect(page.getByRole("heading", { name: "Shop" })).toBeVisible();
  expect(errors).toEqual([]);
});
