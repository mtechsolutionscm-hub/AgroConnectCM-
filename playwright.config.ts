import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  retries: 0,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:8080",
    trace: "on-first-retry",
    headless: true,
    viewport: { width: 1280, height: 900 },
  },
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
});
