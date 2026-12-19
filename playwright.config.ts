import { defineConfig } from "@playwright/test";

const API_PORT = 8788;
const WEB_PORT = 5174;

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  use: { baseURL: `http://127.0.0.1:${WEB_PORT}`, deviceScaleFactor: 2 },
  webServer: [
    {
      command: `UUPON_DB=data/e2e.db npx tsx src/server/seed-cli.ts && UUPON_DB=data/e2e.db PORT=${API_PORT} npx tsx src/server/main.ts`,
      url: `http://localhost:${API_PORT}/api/settings`,
      reuseExistingServer: false,
    },
    {
      command: `API_PORT=${API_PORT} npx vite --port ${WEB_PORT} --strictPort`,
      url: `http://127.0.0.1:${WEB_PORT}`,
      reuseExistingServer: false,
    },
  ],
});
