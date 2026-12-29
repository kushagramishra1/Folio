import { test, expect, click, dialog, workspace, file, closed } from "./hr";
test("mobile drag and drop, partial progress, role picker and recovery", async ({
  page: p,
}) => {
  const { overview } = await workspace(p);
  await p.setViewportSize({ width: 390, height: 844 });
  await click(p, "Upload resumes");
  await expect(dialog(p)).toBeVisible();
  await expect(
    p.getByText("Up to 0 applications.", { exact: false }),
  ).toBeVisible();
  await click(p, "Start screening");
  await expect(dialog(p).getByRole("alert")).toBeVisible();
  const transfer = await p.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(
      new File(
        ["Tara\nSkills: SQL, React, Python\nProjects: Developed a site"],
        "Tara.txt",
        { type: "text/plain" },
      ),
    );
    data.items.add(
      new File(["Unreadable"], "Unreadable.pdf", { type: "application/pdf" }),
    );
    return data;
  });
  await dialog(p)
    .locator(".drop")
    .dispatchEvent("drop", { dataTransfer: transfer });
  await expect(dialog(p)).toContainText("2 resumes");
  await expect
    .poll(() => dialog(p).evaluate((e) => e.scrollWidth - e.clientWidth))
    .toBeLessThanOrEqual(1);
  await click(p, "Start screening");
  await click(p, "View accepted results");
  await closed(p);
  await expect(p.getByRole("status")).toContainText("1 completed", {
    timeout: 30000,
  });
  await p.getByLabel("Select role").selectOption({ index: 1 });
  await expect(p.getByText("No candidates in this view")).toBeVisible();
  await click(p, "Upload resumes");
  await p.getByLabel("Resume files").setInputFiles(file(31));
  await click(p, "Start screening");
  await closed(p);
  await expect(p.getByRole("status")).toContainText("1 completed", {
    timeout: 30000,
  });
  await expect
    .poll(() => p.evaluate(() => document.body.scrollWidth))
    .toBeLessThanOrEqual(390);
  await click(p, "Review Applicant 31");
  await click(p, "Change status");
  await click(p, "Cancel");
  await closed(p);
  await expect.poll(async () => (await overview()).applications.length).toBe(2);
  await p.reload();
  await expect(
    p.getByRole("heading", { name: "Backend", exact: true }),
  ).toBeVisible();
  await p.context().setOffline(true);
  try {
    await p.evaluate(() => {
      window.dispatchEvent(new Event("offline"));
    });
    await click(p, "Upload resumes");
    await p.getByLabel("Resume files").setInputFiles(file(32));
    await click(p, "Start screening");
    await expect(dialog(p).getByRole("alert")).toBeVisible();
  } finally {
    await p.context().setOffline(false);
  }
  await click(p, "Start screening");
  await closed(p);
  await expect.poll(async () => (await overview()).applications.length).toBe(3);
});
