import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "capture.spec.ts",
  outputDir: "../test-results/screenshots",
  reporter: "list",
  timeout: 180_000,
  use: {
    // The lightweight shell can lose Japanese bold font fallback on Linux.
    channel: "chromium",
    locale: "ja-JP",
    contextOptions: { reducedMotion: "reduce" },
    actionTimeout: 15_000,
  },
});
