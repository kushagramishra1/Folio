import {
  test,
  expect,
  workspace,
  click,
  button,
  file,
  dialog,
  closed,
  download,
} from "./hr";
import type { Page } from "@playwright/test";

async function seed(p: Page) {
  const data = await workspace(p);
  await click(p, "Screen resumes");
  await p.getByLabel("Filter by client").selectOption({ label: "Test agency" });
  await p.getByLabel("Search jobs").fill("Backend");
  await click(p, "Select all roles");
  await expect(dialog(p)).toContainText("2 selected");
  await p.getByLabel("Search jobs").clear();
  await p.getByLabel("Resume files").setInputFiles(file(56));
  await click(p, "Start screening");
  await closed(p);
  await expect(p.getByRole("status")).toContainText("1 completed", {
    timeout: 60000,
  });
  await click(p, "Dismiss progress");
  return data;
}
async function decide(p: Page, label: string, next: string) {
  await click(p, "Review Applicant 56");
  await click(p, label);
  await expect(p.locator("[name=status]")).toHaveValue(next);
  await p.locator("select[name=reason]").selectOption("Reviewed role evidence");
  await click(p, "Confirm decision");
  await closed(p);
}
test("dashboard shortcuts, profile settings and scoped report downloads", async ({
  page: p,
}) => {
  const { overview } = await seed(p);
  await click(p, "Home");
  await p.locator(".tiles button").nth(0).click();
  await expect(p.locator(".jobrow")).toHaveCount(2);
  await p.goBack();
  await p.locator(".tiles button").nth(1).click();
  await expect(p.locator("tbody tr")).toHaveCount(1);
  await p.goBack();
  await click(p, "View all jobs");
  await click(p, "View job");
  await click(p, "Filters");
  const exp = p.getByLabel("Years of experience"),
    score = p.getByLabel("Minimum match %");
  await exp.fill("3");
  await expect(p.locator("tbody tr")).toHaveCount(0);
  await exp.fill("2");
  await expect(p.locator("tbody tr")).toHaveCount(1);
  await score.fill("99");
  await expect(p.locator("tbody tr")).toHaveCount(0);
  await score.fill("60");
  await expect(p.locator("tbody tr")).toHaveCount(1);
  await p.getByLabel("Applied since").fill("2099-01-01");
  await expect(p.locator("tbody tr")).toHaveCount(0);
  await p.getByLabel("Applied since").clear();
  await p.locator("tbody .link").first().click();
  await expect(dialog(p)).toContainText("29 months");
  await p.keyboard.press("Escape");
  await closed(p);
  await expect(exp).toHaveValue("2");
  await decide(p, "Shortlist", "Shortlisted");
  await click(p, "Home");
  await click(p, "View shortlists");
  await expect(p.locator("tbody tr")).toHaveCount(1);
  await click(p, "Clients");
  await p.getByText("View details").click();
  await click(p, "Client reports");
  await expect(p.getByLabel("Client", { exact: true })).toHaveValue(
    (await overview()).clients[0].id,
  );
  await p
    .getByLabel("Job", { exact: true })
    .selectOption({ label: "Frontend" });
  await p.getByLabel("Applications since").fill("2099-01-01");
  await expect(button(p, "Export shortlist")).toHaveCount(0);
  await p.getByLabel("Applications since").clear();
  await click(p, "Export shortlist");
  expect(await download(p, "Download")).toContain("Shortlisted");
  await closed(p);
  await click(p, "Settings");
  await p.getByLabel("Display name").fill("Morgan Example");
  await click(p, "Save profile");
  await expect(p.getByText("Profile saved")).toBeVisible();
  await p.reload();
  await expect(p.getByLabel("Display name")).toHaveValue("Morgan Example");
  await click(p, "Account options");
  await click(p, "Close");
  await click(p, "Team members");
  await expect(p.getByLabel("Invite by account code")).toBeVisible();
  await click(p, "Settings");
  await click(p, "Import resumes");
  await expect(p.getByText("Import CSV")).toBeVisible();
  await click(p, "Clients");
  await p.getByText("View details").click();
  await click(p, "Frontend shortlist");
  await decide(p, "Remove from shortlist", "New");
  await expect(p.getByText("No candidates in this view")).toBeVisible();
  await click(p, "Candidates");
  await decide(p, "Reject", "Closed");
  await expect
    .poll(async () => (await overview()).applications[0].status)
    .toBe("Closed");
});
test("interview shortcuts filter pending work, completion persists and feedback stays with the appointment", async ({
  page: p,
}) => {
  await seed(p);
  await click(p, "Review Applicant 56");
  await click(p, "Add note");
  await p.getByLabel("Details", { exact: true }).fill("Check portfolio");
  await click(p, "Save record");
  await expect(dialog(p)).toContainText("Check portfolio");
  await click(p, "Schedule interview");
  const time = p.locator("[name=date]");
  await time.fill("2001-01-01T12:00");
  await p.getByLabel("Interviewer", { exact: true }).fill("Ari");
  await click(p, "Save interview");
  await expect(dialog(p).getByRole("alert")).toContainText("future");
  await time.fill("2035-01-05T12:00");
  await click(p, "Save interview");
  await expect(dialog(p)).toContainText("Interview scheduled");
  await dialog(p)
    .getByRole("button", { name: "Interviews", exact: true })
    .click();
  await expect(dialog(p)).toContainText("Ari");
  await click(p, "Close");
  await click(p, "Home");
  await p.locator(".tiles button").nth(3).click();
  await expect(p.locator(".tabs .active")).toHaveText("Today");
  await expect(p.getByText(/No interviews here/)).toBeVisible();
  await click(p, "Upcoming");
  await expect(p.getByText("Ari", { exact: true })).toBeVisible();
  await click(p, "Home");
  await click(p, "View upcoming interviews");
  await expect
    .soft(p.locator(".tabs .active"))
    .toHaveText("Upcoming", { timeout: 1000 });
  await click(p, "Upcoming");
  await expect(p.getByText("Ari", { exact: true })).toBeVisible();
  await click(p, "Today");
  await expect(p.getByText(/No interviews here/)).toBeVisible();
  await p.clock.setFixedTime(new Date("2035-01-06T18:00:00Z"));
  await click(p, "Home");
  await click(p, "Check past interviews and add feedback");
  await expect
    .soft(p.locator(".tabs .active"))
    .toHaveText("Follow up", { timeout: 1000 });
  await click(p, "Follow up");
  await click(p, "Complete & add feedback");
  await p.getByLabel("Interview feedback").fill("Excellent examples");
  await click(p, "Confirm completion");
  await expect(dialog(p)).toContainText("Excellent examples");
  await click(p, "Close");
  await p.reload();
  await click(p, "Completed");
  await expect(p.getByText("Ari", { exact: true })).toBeVisible();
  await click(p, "Recorded");
  await click(p, "Cancelled");
  await click(p, "All");
  await click(p, "Add feedback");
  await p.getByLabel("Details", { exact: true }).fill("Second opinion");
  await click(p, "Save record");
  await expect(dialog(p)).toContainText("Second opinion");
});
test("activity filters and name hiding also work inside history and on mobile", async ({
  page: p,
}) => {
  await seed(p);
  await click(p, "Home");
  await click(p, "View all activity");
  await p.getByLabel("Filter candidates").selectOption({ index: 1 });
  await p.getByLabel("Filter clients").selectOption({ index: 1 });
  await p.getByLabel("Activity date").fill("2001-01-01");
  await expect(p.getByText("No activity matches these filters.")).toBeVisible();
  await click(p, "Clear filters");
  await p
    .getByText(/screened for 2 jobs/)
    .first()
    .click();
  await p.locator(".timeline details button").first().click();
  await expect(dialog(p)).toContainText("Applicant 56 screened");
  await click(p, "Close");
  await click(p, "Candidates");
  await click(p, "Filters");
  await p.getByLabel("Hide names").check();
  await p.locator("tbody .compact").first().click();
  await dialog(p)
    .getByRole("button", { name: "Activity", exact: true })
    .click();
  await expect
    .soft(dialog(p).getByLabel("Search", { exact: true }))
    .toHaveCount(0, { timeout: 1000 });
  await expect(dialog(p)).not.toContainText("Applicant 56");
  await click(p, "Close");
  await p.setViewportSize({ width: 390, height: 844 });
  await click(p, "Navigation");
  await click(p, "Activity");
  await expect(p.locator(".timeline")).not.toContainText("Applicant 56");
  await click(p, "Navigation");
  await click(p, "Home");
  await expect(p.locator(".welcome")).toBeVisible();
});
test("draft job, review, back and archive controls", async ({ page: p }) => {
  const { overview } = await workspace(p);
  await click(p, "Jobs");
  await click(p, "Create job");
  await click(p, "Continue to requirements");
  await expect(p.getByLabel("Job title")).toBeFocused();
  await p.getByLabel("Job title").fill("Support");
  await p.getByLabel("Openings").fill("3");
  await click(p, "Continue to requirements");
  await p.getByLabel("Required skills").fill("SQL");
  await click(p, "Back");
  await expect(p.getByLabel("Openings")).toHaveValue("3");
  await click(p, "Continue to requirements");
  await p
    .getByRole("combobox", { name: "State", exact: true })
    .selectOption("Draft");
  await click(p, "Review job");
  await expect(dialog(p)).toContainText("SQL");
  await dialog(p)
    .getByRole("button", { name: "Create job", exact: true })
    .click();
  await closed(p);
  await expect(p.getByRole("heading", { name: "Support" })).toBeVisible();
  await click(p, "Edit criteria");
  await p
    .getByRole("combobox", { name: "State", exact: true })
    .selectOption("Archived");
  await click(p, "Save changes");
  await closed(p);
  await expect
    .poll(async () => (await overview()).roles.at(-1).state)
    .toBe("Archived");
  await click(p, "Home");
  await p.locator(".tiles button").first().click();
  await expect(p.locator(".jobrow")).toHaveCount(2);
  await p.getByLabel("Job status").selectOption("");
  await expect(p.locator(".jobrow")).toHaveCount(3);
  await p.goBack();
  await expect(p.locator(".jobrow")).toHaveCount(2);
});
test("failed replacement clears stale ATS results and download", async ({
  page: p,
}) => {
  await workspace(p);
  await click(p, "Check ATS score");
  await click(p, "Try sample");
  await click(p, "Recheck");
  await expect(button(p, "Quick check PDF")).toBeVisible();
  await p.getByLabel("Check file").setInputFiles({
    name: "broken.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("broken"),
  });
  await expect(p.locator("main [role=alert]")).toBeVisible();
  await expect
    .soft(p.getByLabel("Resume text"))
    .toHaveValue("", { timeout: 1000 });
  await expect
    .soft(button(p, "Quick check PDF"))
    .toHaveCount(0, { timeout: 1000 });
  await p.getByLabel("Check file").setInputFiles(file(90));
  await expect(p.getByLabel("Resume text")).toHaveValue(/Applicant 90/);
  await expect(p.locator("main [role=alert]")).toHaveCount(0);
});
test("bulk paging, review, dashboard metrics, history expansion and browser back", async ({
  page: p,
}) => {
  await workspace(p);
  await click(p, "Upload resumes");
  await p
    .getByLabel("Resume files")
    .setInputFiles(Array.from({ length: 26 }, (_, i) => file(i)));
  await click(p, "Start screening");
  await expect(p.getByRole("status")).toContainText("26 completed", {
    timeout: 90000,
  });
  await click(p, "Frontend");
  await click(p, "Dismiss progress");
  await click(p, "Home");
  await click(p, "Review candidates for Frontend");
  await expect(p.getByLabel("Stage", { exact: true })).toHaveValue("New");
  await click(p, "Next");
  await expect(p.locator("tbody tr")).toHaveCount(6);
  for (let i = 0; i < 6; i++) {
    await click(p, "Decision");
    await p
      .locator("select[name=reason]")
      .selectOption("Reviewed role evidence");
    await click(p, "Confirm decision");
    await closed(p);
  }
  await expect.soft(p.locator("tbody tr")).toHaveCount(20, { timeout: 1500 });
  await click(p, "Home");
  await p.locator(".tiles button").nth(2).click();
  await expect(p.locator("tbody tr")).toHaveCount(6);
  await p.goBack();
  await click(p, "View all activity");
  await expect(p.locator(".timeline .entry")).toHaveCount(25);
  await click(p, "Show more");
  expect(await p.locator(".timeline .entry").count()).toBeGreaterThan(25);
  await p.goBack();
  await p.goForward();
  await expect(p.locator(".timeline")).toBeVisible();
});
test("simulated clipboard, scoped team roles, cancellation, and workspace switch", async ({
  page: p,
  browser,
}) => {
  const { me } = await workspace(p);
  await p.evaluate(() => {
    let text = "";
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (v: string) => {
          text = v;
        },
        readText: async () => text,
      },
    });
  });
  await click(p, "Settings");
  await click(p, "Team members");
  await click(p, "Copy my account code");
  await expect(p.getByText(/Account code copied/)).toBeVisible();
  expect(
    await p.evaluate(
      async (id) => (await navigator.clipboard.readText()) === id,
      me.id,
    ),
  ).toBe(true);
  const q = await browser.newPage({ baseURL: "http://127.0.0.1:3126" });
  try {
    const other = await workspace(q);
    await p.getByLabel("Invite by account code").fill(other.me.id);
    for (const value of ["client_viewer", "hiring_manager", "recruiter"])
      await p.getByRole("combobox", { name: "Access" }).selectOption(value);
    await p.getByLabel("Test agency", { exact: true }).check();
    p.once("dialog", (d) => d.dismiss());
    await click(p, "Create invitation");
    await expect(p.getByText(/Private code valid/)).toHaveCount(0);
    p.once("dialog", (d) => d.accept());
    await click(p, "Create invitation");
    const receipt = await p.getByText(/Private code valid/).innerText();
    await click(q, "Settings");
    await click(q, "Team members");
    await q.getByLabel("Accept invitation").fill(receipt.split(" · ")[1]);
    await click(q, "Join workspace");
    await expect(q.getByText("Workspace added to selector")).toBeVisible();
    await q.getByLabel("Workspace", { exact: true }).selectOption({ index: 1 });
    await click(q, "Settings");
    await click(q, "Team members");
    await expect(q.getByLabel("Invite by account code")).toHaveCount(0);
  } finally {
    await q.close();
  }
});
