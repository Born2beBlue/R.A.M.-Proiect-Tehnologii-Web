import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 90_000 + Number(process.env.OFFLINE_MS ?? 0),
  webServer: [
    {
      command: "node server/src/seed.js && node server/src/server.js",
      env: { DB_STORAGE: "e2e.sqlite", PORT: "3000" },
      url: "http://localhost:3000/api/health",
      reuseExistingServer: false,
    },
    {
      command: "npm run build && npm run preview -w client -- --port 4173 --strictPort",
      url: "http://localhost:4173",
      reuseExistingServer: false,
    },
  ],
});
