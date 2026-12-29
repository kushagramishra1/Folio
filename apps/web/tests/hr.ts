import { test, expect, Page } from "@playwright/test";
import { readFileSync } from "node:fs";
const base = "http://127.0.0.1:8126/api/v1";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first();
const click = (p: Page, name: string) =>
  button(p, name).click({ timeout: 12000 });
const dialog = (p: Page) => p.getByRole("dialog");
const closed = (p: Page) => expect(dialog(p)).toHaveCount(0);
const roleNames = ["Frontend", "Backend", "Data analyst", "Full stack"];
const file = (i: number) => ({
  name: "Applicant " + i + ".txt",
  mimeType: "text/plain",
  buffer: Buffer.from(
    "Applicant " +
      i +
      "\napplicant" +
      i +
      "@example.com\nSkills: React, SQL, Node.js\nExperience: Built a site in React\nJan 2022 - May 2024",
  ),
});
const more = async (p: Page, name: string) => {
  if (name === "Talent pool") {
    await click(p, "Candidates");
    await click(p, "All job matches");
    return;
  }
  if (["Team", "Import resumes", "Help"].includes(name))
    await click(p, "Account");
  await click(p, name);
  await closed(p);
};
const download = async (p: Page, label: string) => {
  const pending = p.waitForEvent("download", { timeout: 15000 });
  await click(p, label);
  const bytes = readFileSync(await (await pending).path(), "binary");
  expect(bytes.length).toBeGreaterThan(20);
  return bytes;
};
async function workspace(p: Page, n = 2) {
  const post = async (
    path: string,
    data: unknown,
    headers: Record<string, string> = {},
  ) => {
    const res = await p.request.post(base + path, { data, headers });
    expect(res.ok(), await res.text()).toBeTruthy();
    return res.json();
  };
  const { token } = await post("/auth/session?signup=true", {
    email: crypto.randomUUID() + "@example.com",
    password: "synthetic-only",
  });
  const auth = { Authorization: "Bearer " + token };
  const me = await (
    await p.request.get(base + "/auth/me", { headers: auth })
  ).json();
  const headers = { ...auth, "X-Workspace": me.organizations[0].id };
  const client = await post("/clients", { name: "Test agency" }, headers);
  for (const title of roleNames.slice(0, n))
    await post(
      "/jobs",
      {
        title,
        client,
        required: "React, SQL",
        preferred: "AWS",
        approved: true,
      },
      headers,
    );
  await p.goto("/");
  await p.evaluate((t) => sessionStorage.setItem("token", t), token);
  await p.reload();
  await expect(button(p, "Upload resumes")).toBeVisible();
  return {
    headers,
    me,
    overview: async () =>
      (await p.request.get(base + "/dashboard/overview", { headers })).json(),
  };
}
const errors = new Map<Page, string[]>();
test.beforeEach(async ({ page }) => {
  test.setTimeout(210000);
  page.setDefaultTimeout(15000);
  errors.set(page, []);
  page.on("pageerror", (e) => errors.get(page)!.push(e.message));
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([]);
});
export {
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
};
