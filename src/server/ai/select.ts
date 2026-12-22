import { existsSync } from "node:fs";
import type { AppOptions } from "../app";
import { geminiJsonModel, geminiProviders, type JsonModel } from "./gemini";

/**
 * 依環境變數選擇 AI 供應商（ADR 0008）。
 * 沒設定或 UUPON_AI=mock 時用模擬 AI（測試與 CI 一律如此）；UUPON_AI=gemini 時改接 Gemini。
 * 模型名稱必須明確設定（依 AI Studio 顯示的免費額度選擇），不猜預設值。
 * 金鑰只從伺服器端的環境變數讀取，不寫進程式碼，也不送到瀏覽器（AGENTS.md R10）。
 */
export function aiProvidersFromEnv(
  env: Record<string, string | undefined>,
  makeModel: (apiKey: string) => JsonModel = geminiJsonModel,
): AppOptions {
  const choice = env.UUPON_AI?.trim() || "mock";
  if (choice === "mock") return {};
  if (choice !== "gemini") throw new Error(`UUPON_AI 只能是 mock 或 gemini，收到「${choice}」`);
  const required = (name: string) => {
    const value = env[name]?.trim();
    if (!value) throw new Error(`UUPON_AI=gemini 需要設定 ${name}`);
    return value;
  };
  const apiKey = required("GEMINI_API_KEY");
  const models = { fast: required("UUPON_AI_MODEL_FAST"), smart: required("UUPON_AI_MODEL_SMART") };
  return geminiProviders(makeModel(apiKey), models);
}

/** 搜尋比較接真實 AI 時每題的間隔（毫秒），避開免費方案每分鐘的請求上限；預設 5 秒 */
export function comparisonDelayMs(value: string | undefined): number {
  if (value === undefined || value.trim() === "") return 5000;
  const ms = Number(value);
  if (!Number.isInteger(ms) || ms < 0) throw new Error(`UUPON_AI_DELAY_MS 必須是 0 以上的整數（毫秒），收到「${value}」`);
  return ms;
}

/** 讀取專案根目錄的 .env（不進版控）；已經設定的環境變數不會被覆寫 */
export function loadLocalEnv(file = ".env") {
  if (existsSync(file)) process.loadEnvFile(file);
}
