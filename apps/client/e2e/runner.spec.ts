import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";

async function errorsOf(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/GPU stall|ReadPixels|favicon/.test(m.text()) && errors.push(m.text()));
  return errors;
}

async function lessonPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const chapters: [string, string[]][] = [
    ["Chapter 1: Government", [
      "Democracy is a system of government in which power belongs to the people.",
      "A constitution is the fundamental law that establishes the structure of a government.",
      "Sovereignty is the supreme power of a state to govern itself.",
      "Suffrage is the right of citizens to vote in elections.",
      "The 1987 Constitution has 18 articles.",
    ]],
    ["Chapter 2: Economics", [
      "Inflation is a general increase in the prices of goods and services over time.",
      "Scarcity is the condition of having unlimited wants but limited resources.",
      "A budget is a plan for how money will be earned and spent.",
    ]],
  ];
  for (const [title, paras] of chapters) {
    const page = doc.addPage([595, 842]);
    let y = 780;
    page.drawText(title, { x: 50, y, size: 20, font: bold });
    y -= 40;
    for (const p of paras) {
      page.drawText(p, { x: 50, y, size: 10, font });
      y -= 24;
    }
  }
  return Buffer.from(await doc.save());
}

test("home loads the bundled reviewers and the runner works end to end", async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await errorsOf(page);
  await page.goto("/");
  await expect(page.getByText("Daily goal")).toBeVisible();
  await page.getByRole("button", { name: "Reviewers" }).click();
  await expect(page.getByText("Civil Service Exam (community set)")).toBeVisible();
  await expect(page.getByText(/6\d\d active · 680 total/)).toBeVisible();

  // run with questions; answer every checkpoint card, steer randomly
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.evaluate(() => localStorage.setItem("e2e-hooks", "1"));
  await page.reload();
  await page.getByText("Daily goal").waitFor();
  // CPU-rendered headless Chrome is slow: use the light preset for this functional test
  await page.evaluate(() => (window as any).__store.updateSettings({ quality: "low", showFps: true }));
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("button", { name: "Start run" }).click();
  await expect(page.locator("canvas")).toBeVisible({ timeout: 60_000 });
  // keep a shield up so the run reaches the question encounters
  await page.evaluate(() => setInterval(() => { const s = (window as unknown as { __sim?: { shield: boolean } }).__sim; if (s) s.shield = true; }, 30));
  let answered = 0;
  let gateSeen = false;
  for (let i = 0; i < 200 && !(gateSeen && answered >= 1); i++) {
    if (!gateSeen && (await page.locator(".banner").isVisible())) {
      gateSeen = true;
      await page.screenshot({ path: "apps/client/e2e/__screens__/gate.png" });
    }
    const card = page.locator(".qcard");
    if (await card.isVisible()) {
      const choice = card.locator("button.choice").first();
      if (await choice.isVisible()) await choice.click();
      else await card.getByRole("button", { name: "I don't know" }).click();
      await card.getByRole("button", { name: "Continue" }).click();
      answered++;
    } else if (await page.getByText("Crashed!").isVisible()) {
      break;
    } else {
      await page.keyboard.press(["ArrowLeft", "ArrowRight", "ArrowUp"][i % 3]!);
      await page.waitForTimeout(400);
    }
  }
  expect(answered + (gateSeen ? 1 : 0)).toBeGreaterThan(0);
  if (!(await page.getByText("Crashed!").isVisible())) {
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "End run" }).click();
  } else await page.getByRole("button", { name: "See results" }).click();
  await expect(page.getByText("Run complete")).toBeVisible();
  await expect(page.getByText(/\d+\/\d+ correct/)).toBeVisible();
  await page.screenshot({ path: "apps/client/e2e/__screens__/results.png", fullPage: true });
  await page.getByRole("button", { name: "Home" }).click();

  // practice mode records answers and schedules reviews
  await page.getByRole("button", { name: "Practice", exact: true }).first().click();
  for (let i = 0; i < 10; i++) {
    const card = page.locator(".qcard");
    await expect(card).toBeVisible();
    const choice = card.locator("button.choice").first();
    if (await choice.isVisible()) await choice.click();
    else {
      await card.locator("input.answer").fill("42");
      await card.getByRole("button", { name: "Submit" }).click();
    }
    await card.getByRole("button", { name: /Next|Finish/ }).click();
  }
  await expect(page.getByText("Session complete")).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Progress" }).click();
  await expect(page.getByText(/answered ·/)).toBeVisible();
  await page.screenshot({ path: "apps/client/e2e/__screens__/progress.png", fullPage: true });
  expect(errors).toEqual([]);
});

test("import a PDF, review the report, approve, and play it", async ({ page }) => {
  const errors = await errorsOf(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Reviewers" }).click();
  await page.getByRole("button", { name: "+ New" }).click();
  await page.getByLabel("Reviewer name").fill("Civics Notes");
  await page.getByRole("button", { name: "Create and import" }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: "civics.pdf", mimeType: "application/pdf", buffer: await lessonPdf() });
  await page.getByRole("button", { name: "Start processing" }).click();
  await expect(page.getByText("Processing report: civics.pdf")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Chapter 1: Government")).toBeVisible();
  await expect(page.getByText("Chapter 2: Economics")).toBeVisible();
  await page.screenshot({ path: "apps/client/e2e/__screens__/import-report.png", fullPage: true });
  await page.getByRole("button", { name: /Approve \d+ validated questions/ }).click();
  await expect(page.getByRole("heading", { name: "Civics Notes" })).toBeVisible();
  await page.getByRole("tab", { name: "questions" }).click();
  await expect(page.locator(".chip", { hasText: "approved" }).first()).toBeVisible();
  // open a question and view its source page
  await page.locator(".card button.grow").first().click();
  await expect(page.getByText("Edit question")).toBeVisible();
  await page.getByRole("button", { name: "View source page" }).click();
  await expect(page.locator(".overlay canvas")).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: "apps/client/e2e/__screens__/source.png" });
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "← Back" }).click();
  // practise the imported reviewer
  await page.getByRole("button", { name: "Practice" }).first().click();
  await expect(page.locator(".qcard")).toBeVisible();
  await expect(page.locator(".qcard .topic")).toContainText(/Practice ·/);
  expect(errors).toEqual([]);
});
