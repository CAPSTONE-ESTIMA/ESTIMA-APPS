import { defineConfig, devices } from "@playwright/test";

// PLAYWRIGHT_CHANNEL: "msedge" (bawaan), "chrome", atau "chromium" untuk browser unduhan Playwright.
const channel = process.env.PLAYWRIGHT_CHANNEL ?? "msedge";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  use: {
    baseURL: "http://localhost:3000",
    ...devices["Desktop Chrome"],
    channel,
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev -- --hostname localhost",
    url: "http://localhost:3000/api/health",
    reuseExistingServer: true,
    timeout: 90_000,
  },
});
