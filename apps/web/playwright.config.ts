import { defineConfig } from "@playwright/test";
import { copyFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// Node can report OneDrive files as symbolic links. Playwright silently
// skips these during discovery, even when the files are available locally.
const tests = join(__dirname, "tests");
const sources = readdirSync(tests, { withFileTypes: true }).filter((entry) =>
  entry.name.endsWith(".ts"),
);
let testDir = tests;
if (process.platform === "win32" && sources.some((entry) => !entry.isFile())) {
  testDir = join(__dirname, ".next", "folio-specs");
  if (!process.env.TEST_WORKER_INDEX) {
    mkdirSync(testDir, { recursive: true });
    for (const entry of sources) {
      const src = join(tests, entry.name);
      if (statSync(src).isFile()) copyFileSync(src, join(testDir, entry.name));
    }
  }
}

export default defineConfig({
  testDir,
  testMatch: sources
    .filter((entry) => entry.name.endsWith(".spec.ts"))
    .map((entry) => "**/" + entry.name),
  timeout: 120000,
  use: {
    channel: process.env.CI ? undefined : "msedge",
    baseURL: "http://127.0.0.1:3126",
    viewport: { width: 1366, height: 850 },
  },
  expect: { timeout: 15000 },
});
