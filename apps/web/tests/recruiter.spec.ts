import {
  test,
  expect,
  button,
  click,
  dialog,
  closed,
  more,
  download,
  workspace,
  file,
} from "./hr";
test("100 resumes x four roles, replay, pagination, compare, exports, filters and rescreen", async ({
  page: p,
}) => {
  const { overview } = await workspace(p, 4);
  const files = Array.from({ length: 100 }, (_, i) => file(i));
  await click(p, "Upload resumes");
  await click(p, "Select all roles");
  await click(p, "Clear roles");
  await click(p, "Select all roles");
  const picker = p.getByLabel("Resume files");
  await picker.setInputFiles(file(0));
  await click(p, "Clear files");
  await picker.setInputFiles(files);
  await expect(dialog(p)).toContainText("Up to 400 applications");
  await p.screenshot({ path: "test-results/bulk-upload.png" });
  await click(p, "Start screening");
  await expect(dialog(p)).toHaveCount(0, { timeout: 60000 });
  await expect(p.getByRole("status")).toContainText("100 completed", {
    timeout: 120000,
  });
  let data = await overview();
  await p.screenshot({ path: "test-results/bulk-results.png" });
  expect([
    data.documents.length,
    data.applications.length,
    data.results.length,
    data.jobs.length,
  ]).toEqual([100, 400, 400, 100]);
  await click(p, "View role matrix");
  await expect(p.locator("tbody tr")).toHaveCount(100);
  await expect(p.locator("tbody button")).toHaveCount(400);
  await p.locator("tbody button").first().click();
  await expect(dialog(p)).toContainText("Applied example");
  await click(p, "Close");
  await click(p, "Candidates");
  await click(p, "Dismiss progress");
  await click(p, "Next");
  await click(p, "Previous");
  await click(p, "Filters");
  await p.getByLabel("Sort").selectOption("Name");
  await p.getByLabel("Sort").selectOption("Coverage");
  await p.getByLabel("Stage").selectOption("Interview");
  await expect(p.getByText("No candidates in this view")).toBeVisible();
  await p.getByLabel("Stage").selectOption("New");
  for (const v of [
    "Mention only",
    "Check duplicate",
    "Missing required",
    "Unreadable",
    "Pending",
    "Stale",
    "All evidence",
  ])
    await p.getByLabel("Evidence filter").selectOption(v);
  await p.getByLabel("Hide names").check();
  await expect(p.locator("tbody")).not.toContainText("Applicant");
  await p.getByLabel("Hide names").uncheck();
  await p.getByLabel("Search", { exact: true }).fill("Applicant 42");
  await expect(p.locator("tbody tr")).toHaveCount(1);
  await p.getByLabel("Search", { exact: true }).fill("");
  await p.locator("tbody input").first().check();
  await click(p, "Next");
  await p.locator("tbody input").first().check();
  await click(p, "Compare");
  await expect(dialog(p).locator(":scope > section")).toHaveCount(2);
  await dialog(p).getByText("ATS breakdown").first().click();
  await click(p, "Close");
  await click(p, "Select all results");
  await expect(p.getByText("100 selected")).toBeVisible();
  for (const fmt of ["csv", "xlsx", "pdf"]) {
    await click(p, "Export selected");
    await p.locator("select[name=format]").selectOption(fmt);
    const content = await download(p, "Download");
    if (fmt === "csv") expect(content.trim().split("\n")).toHaveLength(101);
    else expect(content.startsWith(fmt === "pdf" ? "%PDF" : "PK")).toBeTruthy();
    await closed(p);
  }
  await click(p, "Clear");
  await click(p, "Upload resumes");
  await click(p, "Select all roles");
  await picker.setInputFiles(files);
  await click(p, "Start screening");
  await expect(p.getByText("All results already available")).toBeVisible({
    timeout: 45000,
  });
  data = await overview();
  expect(data.applications.length).toBe(400);
  await click(p, "Edit criteria");
  await click(p, "Close");
  await click(p, "Edit criteria");
  await p.getByLabel("Required skills").fill("React, SQL, Node.js");
  await p.getByLabel("I approve these criteria").check();
  await click(p, "Save changes");
  await closed(p);
  await expect(p.getByText(/Requirements changed · screen again/).first()).toBeVisible();
  await p.getByLabel("Select all", { exact: true }).check();
  await click(p, "Screen again");
  await expect
    .poll(async () => (await overview()).results.length, {
      timeout: 60000,
      intervals: [1500],
    })
    .toBe(500);
});
test("mixed upload, removal, replacement and pasted resume", async ({
  page: p,
}) => {
  const { overview } = await workspace(p);
  await click(p, "Upload resumes");
  const picker = p.getByLabel("Resume files");
  await picker.setInputFiles([
    file(1),
    file(2),
    {
      name: "bad.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("broken"),
    },
  ]);
  await click(p, "Remove Applicant 2.txt");
  await click(p, "Start screening");
  await expect(dialog(p)).toContainText("1 accepted");
  await click(p, "Remove bad.pdf");
  await picker.setInputFiles(file(3));
  await click(p, "Submit remaining files");
  await closed(p);
  await expect(p.getByRole("status")).toContainText("2 completed");
  await click(p, "Upload resumes");
  await p.getByText("Paste resume text").click();
  await p
    .getByLabel("Paste resume", { exact: true })
    .fill("Person Four\nSkills: SQL and React\nProjects: Built a site.");
  await click(p, "Start screening");
  await expect(dialog(p)).toContainText("Enter a candidate name");
  await p.getByLabel("Candidate name for pasted text").fill("Person Four");
  await click(p, "Start screening");
  await closed(p);
  await expect.poll(async () => (await overview()).results.length).toBe(3);
  await p.getByLabel("Select all", { exact: true }).check();
  await click(p, "Screen for other roles");
  await dialog(p)
    .getByLabel(/Backend/)
    .check();
  await dialog(p)
    .getByLabel(/permission to reuse/)
    .check();
  await click(p, "Confirm screening");
  await closed(p);
  await expect.poll(async () => (await overview()).results.length).toBe(6);
  expect((await overview()).documents.length).toBe(3);
});
