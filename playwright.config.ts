import { defineConfig } from "@playwright/test";

const API_PORT = 8788;
const WEB_PORT = 5174;

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  use: { baseURL: `http://127.0.0.1:${WEB_PORT}`, deviceScaleFactor: 2 },
  webServer: [
    {
      // 環境變數用 env 傳，不寫在指令前面（那種寫法 Windows 不支援）
      command: "npx tsx src/server/seed-cli.ts && npx tsx src/server/main.ts",
      env: { UUPON_DB: "data/e2e.db", PORT: String(API_PORT) },
      url: `http://localhost:${API_PORT}/api/settings`,
      reuseExistingServer: false,
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort`,
      env: { API_PORT: String(API_PORT) },
      url: `http://127.0.0.1:${WEB_PORT}`,
      reuseExistingServer: false,
    },
  ],
});
