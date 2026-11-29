import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "apps/client/e2e",
  timeout: 60_000,
  use: { baseURL: "http://localhost:4173", headless: true, viewport: { width: 390, height: 844 } },
  webServer: { command: "npx vite preview --port 4173 --strictPort", cwd: "apps/client", port: 4173, reuseExistingServer: true },
});
