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
test("profile actions, interview, corrections, stages, history, sharing and revocation", async ({
  page: p,
  browser,
}) => {
  const { overview, headers } = await workspace(p);
  await click(p, "View job");
  await click(p, "Upload resumes");
  await p.getByLabel("Resume files").setInputFiles(file(7));
  await click(p, "Start screening");
  await closed(p);
  await expect(p.getByRole("status")).toContainText("1 completed");
  await click(p, "Dismiss progress");
  await click(p, "80/100");
  await expect(dialog(p)).toContainText("Quick text check");
  await click(p, "Resume");
  expect(await download(p, "Download original")).toContain(
    "applicant7@example.com",
  );
  await click(p, "Experience");
  await expect(dialog(p)).toContainText("29 dated employment months");
  await dialog(p).locator("summary").first().click();
  await click(p, "Overview");
  await click(p, "Past results");
  await dialog(p).locator("summary").first().click();
  await click(p, "Interview questions");
  await dialog(p).locator("textarea").first().fill("What did you build?");
  await click(p, "Approve question");
  await expect(dialog(p)).toContainText("What did you build?");
  for (const action of [
    "Note",
    "Correction",
    "Feedback",
    "Question",
    "Interview",
    "Cancel interview",
  ]) {
    await click(p, "Notes");
    await dialog(p).locator("[name=action]").selectOption(action);
    await dialog(p)
      .locator("[name=reason]")
      .fill(action + " for 21 March 10am IST");
    await click(p, "Save record");
    await expect(dialog(p)).toContainText(action + " for 21 March");
  }
  await click(p, "Close");
  await more(p, "Interviews");
  await click(p, "Applicant 7");
  await expect(dialog(p)).toContainText("Cancel interview");
  await click(p, "Close");
  await click(p, "Candidates");
  await click(p, "Decision");
  await click(p, "Cancel");
  expect((await overview()).applications[0].status).toBe("New");
  for (const stage of [
    "On hold",
    "Needs review",
    "Interview",
    "Offer",
    "Closed",
    "New",
    "Shortlisted",
  ]) {
    await click(p, "Decision");
    await p.locator("[name=status]").selectOption(stage);
    await p.locator("[name=reason]").selectOption("Revisit decision");
    await click(p, "Confirm decision");
    await closed(p);
    expect((await overview()).applications[0].status).toBe(stage);
  }
  await p.locator("tbody .compact").first().click();
  await dialog(p)
    .getByRole("button", { name: "Activity", exact: true })
    .click();
  await p.getByText("Decision snapshot").first().click();
  await click(p, "Close");
  for (const tab of ["New", "On hold", "All candidates", "Shortlisted"])
    await p.locator(".tabs button").filter({ hasText: tab }).first().click();
  await click(p, "Shortlists");
  await p.getByLabel("Select all", { exact: true }).check();
  await click(p, "Share shortlist");
  await click(p, "Create private link");
  const url = await p.getByLabel("Private link").inputValue();
  const guest = await browser.newPage();
  try {
    await guest.goto(url);
    await expect(guest.getByLabel("Email")).toBeVisible();
    const viewer = await workspace(guest, 1);
    const base = "http://127.0.0.1:8126/api/v1";
    const invite = await p.request.post(base + "/invitations", {
      headers,
      data: { actor_id: viewer.me.id, access: "client_viewer" },
    });
    expect(invite.ok()).toBeTruthy();
    const accepted = await guest.request.post(base + "/invitations/accept", {
      headers: viewer.headers,
      data: await invite.json(),
    });
    expect(accepted.ok()).toBeTruthy();
    await guest.goto(url);
    await guest.reload();
    await click(guest, "Open shared shortlist");
    await expect(guest.getByText(/Candidate 1/)).toBeVisible();
    await expect(guest.locator("body")).not.toContainText("Applicant 7");
    await click(p, "Close");
    await more(p, "Reports");
    await click(p, "Revoke");
    await expect(button(p, "Revoke")).toHaveCount(0);
    await guest.reload();
    await click(guest, "Open shared shortlist");
    await expect(guest.locator(".error")).toBeVisible();
  } finally {
    await guest.close();
  }
  await p
    .getByLabel("Client", { exact: true })
    .selectOption({ label: "Test agency" });
  await click(p, "Export screening report");
  await p.getByLabel("Anonymize names").uncheck();
  expect(await download(p, "Download")).toContain("Applicant 7");
  await closed(p);
  await more(p, "Reports");
  await click(p, "Export screening report");
  await click(p, "Close");
  await click(p, "Activity");
  await p.getByLabel("Search", { exact: true }).fill("Decision");
  await expect(p.locator(".entry").first()).toContainText("Applicant 7");
  await expect(p.locator(".timeline")).not.toContainText(
    /checked ai provider|[a-f0-9]{8}-[a-f0-9]{4}|· v[0-9]/i,
  );
});
test("clients, role editing, CSV, assignment, team invitation, workspace and help", async ({
  page: p,
  browser,
}) => {
  const { overview } = await workspace(p);
  await more(p, "Clients");
  await click(p, "Edit");
  await p.getByText("Additional details").click();
  await p.getByLabel("Company", { exact: true }).fill("Agency Ltd");
  await click(p, "Save client");
  await closed(p);
  expect((await overview()).clients[0].details.Company).toBe("Agency Ltd");
  await click(p, "Add client");
  await p.getByLabel("Client name").fill("Temporary");
  await click(p, "Save client");
  await closed(p);
  await p.getByLabel("Search", { exact: true }).fill("Temporary");
  await click(p, "Edit");
  await p.getByLabel("Archive", { exact: true }).check();
  await click(p, "Save client");
  await closed(p);
  await expect(p.getByText("Archived", { exact: false }).first()).toBeVisible();
  await p.getByLabel("Search", { exact: true }).fill("Test");
  await click(p, "Frontend");
  await click(p, "Edit criteria");
  await dialog(p).getByText("Analyze a job description").click();
  await dialog(p).locator("[name=Description]").fill("React is required");
  await click(p, "Analyze description");
  await expect(dialog(p)).toContainText("suggestions to review");
  await click(p, "Add preferred");
  await expect(dialog(p).locator("[name=preferred]")).toHaveValue(/React/);
  await click(p, "Add required");
  await expect(dialog(p).locator("[name=required]")).toHaveValue(/React/);
  await expect(dialog(p).locator("[name=preferred]")).not.toHaveValue(/React/);
  await click(p, "Close");
  await more(p, "Jobs");
  await click(p, "View job");
  await more(p, "Import resumes");
  await p.getByText("Import CSV").click();
  await p.locator("[name=csv]").setInputFiles({
    name: "import.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "person,cv\nJane,Skills: React and Node.js and SQL\n,missing",
    ),
  });
  await p.locator("[name=name]").fill("person");
  await p.locator("[name=resume]").fill("cv");
  await click(p, "Preview");
  await expect(p.getByText(/Invalid name/)).toBeVisible();
  await click(p, "Import valid rows");
  await expect(p.getByText(/Jane.*Imported/)).toBeVisible();
  await more(p, "Talent pool");
  await click(p, "Assign");
  await click(p, "Confirm screening");
  await closed(p);
  await expect.poll(async () => (await overview()).results.length).toBe(2);
  await more(p, "Help");
  await expect(p.getByText("Walk through a review")).toBeVisible();
  await click(p, "Account");
  await click(p, "Team");
  const colleague = await browser.newPage({ baseURL: "http://127.0.0.1:3126" });
  try {
    const { me } = await workspace(colleague);
    await p.getByLabel("Invite by account code").fill(me.id);
    p.once("dialog", (d) => d.accept());
    await click(p, "Create admin invitation");
    const code = (await p.getByText(/Private code valid/).innerText()).split(
      " · ",
    )[1];
    await more(colleague, "Team");
    await colleague.getByLabel("Accept invitation").fill(code);
    await click(colleague, "Join workspace");
    await expect(
      colleague.getByText("Workspace added to selector"),
    ).toBeVisible();
    await colleague
      .getByLabel("Workspace", { exact: true })
      .selectOption({ index: 1 });
    await expect(
      colleague.locator(".tiles .tile").nth(1).getByText("1", { exact: true }),
    ).toBeVisible();
  } finally {
    await colleague.close();
  }
  await more(p, "Settings");
  await p.getByLabel("Workspace name").fill("Other desk");
  await click(p, "Create workspace");
  await expect(
    p.locator(".tiles .tile").nth(1).getByText("0", { exact: true }),
  ).toBeVisible();
  await click(p, "Explore fictional data");
  await click(p, "Reset demo");
  await click(p, "Confirm reset");
  await expect(
    p.locator(".tiles .tile").nth(1).getByText("30", { exact: true }),
  ).toBeVisible({ timeout: 50000 });
});
test("ATS file upload and edits, corrupt parser retry and cancellation", async ({
  page: p,
}) => {
  const { overview } = await workspace(p);
  await click(p, "Check ATS score");
  await p.getByLabel("Check file").setInputFiles(file(1));
  await expect(p.getByText("80/100").first()).toBeVisible();
  await click(p, "Try sample");
  const area = p.getByLabel("Resume text");
  await area.fill((await area.inputValue()) + "\nEducation: BSc");
  await click(p, "Recheck");
  await expect(p.getByText("100/100").first()).toBeVisible();
  expect(await download(p, "Quick check PDF")).toContain("%PDF");
  expect((await overview()).applications.length).toBe(0);
  await click(p, "Home");
  await click(p, "Upload resumes");
  await p.getByLabel("Resume files").setInputFiles([
    {
      name: "corrupt.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\nunreadable"),
    },
    file(2),
  ]);
  await click(p, "Start screening");
  await expect(button(p, "Review issues")).toBeVisible({ timeout: 120000 });
  await click(p, "Review issues");
  await click(p, "Retry");
  await expect(button(p, "Cancel")).toBeVisible();
  await click(p, "Cancel");
  await expect(p.getByText(/corrupt.*Cancelled/)).toBeVisible();
  await click(p, "Retry");
  await expect(p.getByText(/corrupt.*Failed/)).toBeVisible({ timeout: 30000 });
});
