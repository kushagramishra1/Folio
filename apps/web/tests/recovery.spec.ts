import { test, expect, button, click, closed, workspace, file } from "./hr";

test("recover from interrupted dashboard requests and sign out during outage", async ({
  page: p,
}) => {
  await workspace(p);
  const dashboard = "**/api/v1/dashboard/overview";
  await p.route(dashboard, (r) => r.abort("failed"), { times: 1 });
  await p.reload();
  await click(p, "Retry");
  await expect(button(p, "Upload resumes")).toBeVisible();
  await click(p, "Upload resumes");
  await p.getByLabel("Resume files").setInputFiles(file(42));
  await p.route(dashboard, (r) => r.abort("failed"));
  await click(p, "Start screening");
  await closed(p);
  await expect(button(p, "Refresh failed · Retry")).toBeVisible();
  await p.unroute(dashboard);
  await click(p, "Refresh failed · Retry");
  await expect(button(p, "Review Applicant 42")).toBeVisible();
  await click(p, "Dismiss progress");
  await p.route(dashboard, (r) => r.abort("failed"), { times: 1 });
  await p.reload();
  await click(p, "Sign out");
  await expect(p.getByRole("heading", { name: "Sign in" })).toBeVisible();
  expect(await p.evaluate(() => sessionStorage.getItem("token"))).toBeNull();
});

test("API HTML fallback and expired sessions fail closed", async ({ page }) => {
  await workspace(page);
  await page.route("**/api/v1/auth/me", (r) =>
    r.fulfill({ contentType: "text/html", body: "<html>unexpected</html>" }),
  );
  await page.reload();
  await expect(page.getByText(/Application service unavailable/)).toBeVisible();
  await page.unroute("**/api/v1/auth/me");
  await page.route("**/api/v1/auth/me", (r) =>
    r.fulfill({ status: 401, json: { detail: "Expired" } }),
  );
  await click(page, "Retry");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("token"))).toBeNull();
});
