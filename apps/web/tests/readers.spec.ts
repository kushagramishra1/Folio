import { zipSync, strToU8 } from "fflate";
import { test, expect, workspace, click } from "./hr";

test("scanner-free workspace transmits only extracted text to ATS", async ({
  page,
}) => {
  await page.route("**/api/v1/dashboard/overview", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), text_only: true },
    });
  });
  await workspace(page);
  await click(page, "Check ATS score");
  await expect(page.getByText(/Files are read on this device/)).toBeVisible();
  const source = await page.context().newPage();
  await source.setContent(
    '<div style="font:46px Arial">Skills: React and SQL for development</div>',
  );
  const pdf = await source.pdf();
  const image = await source.locator("div").screenshot();
  await source.close();
  const doc = zipSync({
    "word/document.xml": strToU8(
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t>Skills: React and SQL</w:t><w:br/><w:t>Experience</w:t><w:cr/><w:t>Jan 2022</w:t><w:tab/><w:t>- May 2024</w:t></w:r></w:p></w:document>',
    ),
  });
  for (const [ext, buffer] of [
    ["pdf", pdf],
    ["docx", Buffer.from(doc)],
    ["png", image],
  ] as const) {
    const input = page.getByLabel("Check file");
    const result = page.getByLabel("Resume text");
    await result.fill("");
    const sent = page.waitForRequest("**/api/v1/ats/check", { timeout: 45000 });
    await input.setInputFiles({
      name: "test." + ext,
      mimeType: ext === "png" ? "image/png" : "application/octet-stream",
      buffer,
    });
    const body = (await sent).postDataBuffer()!.toString();
    expect(body).toContain('filename="test.txt"');
    expect(body).toContain("React");
    await expect(result).toHaveValue(/React/);
    if (ext === "docx") {
      await expect(result).toHaveValue(
        "Skills: React and SQL\nExperience\nJan 2022\t- May 2024",
      );
    }
  }
});
