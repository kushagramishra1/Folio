import { test, expect } from "@playwright/test";
test("isolated synthetic workspace and evidence matrix", async ({ page }) => {
  test.setTimeout(240000);
  await page.goto("/");
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await click("Create account");
  await page.getByLabel("Email").fill("demo" + Date.now() + "@example.com");
  await page.getByLabel("Password").fill("synthetic-only");
  await click("Create account");
  await expect(page.getByRole("navigation")).toBeVisible();
  await expect(page.getByRole("navigation")).not.toContainText("Help");
  await click("Account");
  await click("Help");
  await click("Open demo workspace");
  await expect(
    page.locator(".tiles .tile").nth(1).getByText("30", { exact: true }),
  ).toBeVisible({
    timeout: 45000,
  });
  await expect(page.getByText(/27 completed · 3 outstanding/)).toBeVisible({
    timeout: 180000,
  });
  await page.screenshot({
    path: "test-results/demo.png",
    fullPage: true,
  });
  await click("Candidates");
  await click("All job matches");
  await expect(page.locator("tbody tr")).toHaveCount(30);
  await page.screenshot({ path: "test-results/matrix.png" });
  await page
    .getByLabel("Workspace", { exact: true })
    .selectOption({ label: "My workspace" });
  await expect(
    page.locator(".tiles .tile").nth(1).getByText("0", { exact: true }),
  ).toBeVisible();
});
