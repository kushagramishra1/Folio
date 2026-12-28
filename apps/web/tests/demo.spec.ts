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
  await expect(page.getByRole("navigation")).not.toContainText("Demo guide");
  await click("More");
  await click("Demo guide");
  await click("Open demo workspace");
  await expect(page.getByText(/30 unique files/)).toBeVisible({
    timeout: 45000,
  });
  await expect(page.getByText(/27 completed · 3 outstanding/)).toBeVisible({
    timeout: 180000,
  });
  await page.screenshot({
    path: "../../docs/screens/demo.png",
    fullPage: true,
  });
  await click("More");
  await click("Talent pool");
  await expect(page.locator("tbody tr")).toHaveCount(30);
  await page.screenshot({ path: "../../docs/screens/matrix.png" });
  await page
    .getByLabel("Workspace", { exact: true })
    .selectOption({ label: "My workspace" });
  await expect(page.getByText(/0 unique files/)).toBeVisible();
});
