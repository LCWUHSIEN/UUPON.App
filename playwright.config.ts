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
      // UUPON_AI 固定為模擬 AI：.env 不會覆寫已設定的變數，所以本機設了 Gemini 也不會在測試中呼叫真實模型（ADR 0008）
      env: { UUPON_DB: "data/e2e.db", PORT: String(API_PORT), UUPON_AI: "mock", UUPON_IMAGES: "mock" },
      url: `http://localhost:${API_PORT}/api/settings`,
      reuseExistingServer: false,
    },
    {
      // --bypass-lock：開發伺服器（npm run dev）開著時，Vite 預設拒絕同一專案再啟動一個；測試用不同的埠，不會互相影響
      command: `npx vite --port ${WEB_PORT} --strictPort --bypass-lock`,
      env: { API_PORT: String(API_PORT) },
      url: `http://127.0.0.1:${WEB_PORT}`,
      reuseExistingServer: false,
    },
  ],
});
