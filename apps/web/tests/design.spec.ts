import { test, expect, workspace, click, dialog, file } from "./hr";

test("workspace search, unique review queue, role switch and keyboard navigation", async ({
  page: p,
}) => {
  const { overview } = await workspace(p, 4);
  await click(p, "Upload resumes");
  await click(p, "Select all roles");
  await p.getByLabel("Resume files").setInputFiles([file(1), file(2)]);
  await click(p, "Start screening");
  await expect(p.getByRole("status")).toContainText("2 completed", {
    timeout: 90000,
  });
  await click(p, "Dismiss progress");
  await click(p, "Home");
  const data = await overview();
  expect(data.results).toHaveLength(8);
  await expect(p.locator(".intro")).toContainText("2 candidates to review");
  await expect(p.locator(".briefing tbody tr")).toHaveCount(2);
  await expect(p.locator(".tiles button").nth(1).locator("b")).toHaveText("2");
  await p.locator(".briefing tbody .link").first().click();
  await expect(dialog(p).locator(".matches progress")).toHaveCount(4);
  await dialog(p).locator(".matches button").nth(1).click();
  await expect(dialog(p).locator(".matches button").nth(1)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await p.keyboard.press("Escape");
  await click(p, "Find candidates");
  const search = p.getByLabel("Search", { exact: true });
  await expect(search).toBeFocused();
  await search.fill("Applicant 1");
  await expect(p.locator("tbody tr")).toHaveCount(1);
  await expect(p.locator("tbody button")).toHaveCount(4);
  await p.locator("tbody button").first().click();
  await p.keyboard.press("Escape");
  await expect(search).toHaveValue("Applicant 1");
  await click(p, "Home");
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1366, 768],
    [1280, 800],
    [1024, 768],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await p.setViewportSize({ width, height });
    await expect
      .poll(() => p.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
    await expect(p.locator("aside nav")).toHaveCount(width > 900 ? 1 : 0);
    if (width <= 900) {
      const menu = p.getByRole("button", { name: "Navigation", exact: true });
      await menu.click();
      await expect(dialog(p)).toBeVisible();
      await p.keyboard.press("Escape");
      await expect(menu).toBeFocused();
    }
  }
});
