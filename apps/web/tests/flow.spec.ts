import { test, expect } from "@playwright/test";
import { readFileSync } from "fs";
test("review once across two vacancies", async ({ page: p }) => {
  test.setTimeout(240000);
  const email = "synthetic" + Date.now() + "@example.com";
  const btn = (name: string) =>
    p.getByRole("button", { name, exact: true }).first();
  const field = (label: string) => p.getByLabel(label, { exact: true }).first();
  const snap = async (name: string) =>
    p.screenshot({
      path: "test-results/" + name + ".png",
      fullPage: true,
    });
  const signin = async () => {
    await field("Email").fill(email);
    await field("Password").fill("only-synthetic");
  };
  p.on("pageerror", (e) => console.log(e.message));
  await p.goto("/");
  await btn("Create account").click();
  await signin();
  await btn("Create account").click();
  await btn("Add client").click();
  await field("Client name").fill("Lumina Labs");
  await btn("Save client").click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
  await expect(
    p.getByText("Create the first job for Lumina Labs"),
  ).toBeVisible();
  for (const [title, required, preferred] of [
    [
      "Frontend Developer",
      "Next.js, React, TypeScript, JavaScript, Tailwind CSS",
      "Git, REST APIs, Jest, Node.js, Figma",
    ],
    ["Backend Developer", "Node.js, SQL, REST APIs, Git", "AWS, Docker"],
  ]) {
    await btn("Home").click();
    await btn("Create job").click();
    await field("Job title").fill(title);
    await btn("Continue to requirements").click();
    await field("Required skills").fill(required);
    await field("Preferred skills").fill(preferred);
    await btn("Review job").click();
    await field("I approve these criteria").check();
    await p
      .getByRole("dialog")
      .getByRole("button", { name: "Create job", exact: true })
      .click();
    await expect(p.getByRole("heading", { name: title })).toBeVisible();
  }
  await btn("Upload resumes").click();
  await p.getByLabel(/Lumina Labs · Frontend/).check();
  await snap("upload");
  await p.locator("input[type=file]").setInputFiles({
    name: "Sam Verma.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "Sam Verma\nsam@example.com\nSkills: Next JS, React, TypeScript, JavaScript, Tailwind CSS, Git, SQL\nProjects: Built a storefront using Next JS and React.\n2023 – Present",
    ),
  });
  await btn("Start screening").click();
  await expect(p.getByText("33%", { exact: true })).toBeVisible({
    timeout: 60000,
  });
  await btn("Home").click();
  for (const width of [390, 768, 1366, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    await expect
      .poll(() => p.evaluate(() => document.body.scrollWidth))
      .toBeLessThanOrEqual(width);
    await snap("home-" + width);
  }
  await btn("View job").click();
  await expect(p.getByText("60%", { exact: true })).toBeVisible();
  for (const width of [390, 768, 1366, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    await expect
      .poll(() => p.evaluate(() => document.body.scrollWidth))
      .toBeLessThanOrEqual(width);
    await snap("screening-" + width);
  }
  await btn("Review Sam Verma").click();
  await snap("profile");
  await btn("Change status").click();
  await p.locator("select[name=reason]").selectOption("Reviewed role evidence");
  await snap("decision");
  await btn("Confirm decision").click();
  await btn("Shortlists").click();
  await expect(p.getByText("60%")).toBeVisible();
  await snap("shortlist");
  await btn("Export").click();
  const wait = p.waitForEvent("download");
  await btn("Download").click();
  const csv = readFileSync(await (await wait).path(), "utf8");
  expect(csv).toContain("Shortlisted");
  expect(csv).not.toContain("Sam Verma");
  await btn("Check ATS score").click();
  await btn("Try sample").click();
  await btn("Recheck").click();
  await expect(p.getByText("80/100").first()).toBeVisible();
  await snap("ats");
  await btn("Account").click();
  await btn("Logout").click();
  await signin();
  await btn("Sign in").click();
  await btn("Shortlists").click();
  await expect(p.getByText("60%")).toBeVisible();
});
