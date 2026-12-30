import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "ikimono-scan",
    compatibilityDate: "2026-08-10",
    assets: { notFoundHandling: "single-page-application" },
    observability: { enabled: false },
  },
});
