import { test, workspace, click, file, expect } from "./hr";
test("synthetic walkthrough", async ({ page: p }) => {
  await p.setViewportSize({ width: 1366, height: 768 });
  const snap = async (name: string) => {
    await p.evaluate(() => document.fonts.ready.then(() => true));
    await p.screenshot({
      path: "ux-review/after/" + name + ".png",
      fullPage: true,
    });
  };
  await p.goto("/");
  await p.getByLabel("Email").waitFor();
  await snap("login");
  await workspace(p);
  await click(p, "Upload resumes");
  await click(p, "Select all roles");
  await p.getByLabel("Resume files").setInputFiles([file(7), file(8)]);
  await snap("upload");
  await click(p, "Start screening");
  await expect(p.getByRole("status")).toContainText("2 completed", {
    timeout: 90000,
  });
  await click(p, "Dismiss progress");
  await snap("candidates");
  await click(p, "Review Applicant 7");
  await snap("profile");
  await click(p, "Schedule interview");
  const when = new Date(Date.now() + 86400000);
  await p
    .locator("[name=date]")
    .fill(
      new Date(+when - when.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16),
    );
  await p.locator("[name=host]").fill("Folio Recruiter");
  await click(p, "Save interview");
  await expect(p.getByRole("dialog")).toContainText("Interview scheduled");
  await click(p, "Change status");
  await p.locator("select[name=reason]").selectOption("Reviewed role evidence");
  await click(p, "Confirm decision");
  await expect(p.getByRole("dialog")).toHaveCount(0);
  for (const [v, n] of Object.entries({
    Home: "home",
    Clients: "clients",
    "Job roles": "jobs",
    Shortlist: "shortlists",
    Interviews: "interviews",
    Reports: "reports",
    "ATS checker": "ats",
    Activity: "activity",
    Settings: "settings",
    "Talent pool": "matrix",
  })) {
    await p.goto("/?view=" + encodeURIComponent(v));
    await p.getByRole("navigation").waitFor();
    if (v === "Interviews")
      await expect(p.locator("main")).toContainText("Folio Recruiter");
    await expect(p.locator("main")).not.toContainText(
      /checked ai provider|[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}|\bv\d+\b|supabase|gemini|groq|AI_APPROVED_ORGS|traceback/i,
    );
    if (v === "Activity") {
      await expect(p.getByText(/screened for 2 jobs/)).toHaveCount(2);
      await p.getByLabel("Filter jobs").selectOption({ index: 1 });
      await expect(p.locator(".timeline")).not.toContainText(
        "screened for 2 jobs",
      );
      await click(p, "Clear filters");
    }
    await snap(n);
    for (const width of [390, 768]) {
      await p.setViewportSize({ width, height: 844 });
      await expect
        .poll(() => p.evaluate(() => document.body.scrollWidth))
        .toBeLessThanOrEqual(width);
      if (width === 390) {
        await snap(n + "-mobile");
        if (v === "Home") {
          await click(p, "Navigation");
          await expect(p.getByRole("navigation")).toBeVisible();
          await click(p, "Close menu");
        }
      }
    }
    await p.setViewportSize({ width: 1366, height: 768 });
    if (v === "Job roles") {
      await click(p, "Create job");
      await snap("create");
      await click(p, "Close");
    }
  }
});
