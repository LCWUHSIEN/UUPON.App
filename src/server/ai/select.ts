import { existsSync } from "node:fs";
import type { AppOptions } from "../app";
import { geminiJsonModel, geminiProviders, type JsonModel } from "./gemini";

/** 尚未取得 AI Studio 的額度資訊前的預設模型；以環境變數 UUPON_AI_MODEL_FAST / UUPON_AI_MODEL_SMART 覆寫 */
export const defaultGeminiModels = { fast: "gemini-3.8-flash", smart: "gemini-3.8-flash" };

/**
 * 依環境變數選擇 AI 供應商（ADR 0008）。
 * 沒設定或 UUPON_AI=mock 時用模擬 AI（測試與 CI 一律如此）；UUPON_AI=gemini 時改接 Gemini。
 * 金鑰只從伺服器端的環境變數讀取，不寫進程式碼，也不送到瀏覽器（AGENTS.md R10）。
 */
export function aiProvidersFromEnv(
  env: Record<string, string | undefined>,
  makeModel: (apiKey: string) => JsonModel = geminiJsonModel,
): AppOptions {
  const choice = env.UUPON_AI?.trim() || "mock";
  if (choice === "mock") return {};
  if (choice !== "gemini") throw new Error(`UUPON_AI 只能是 mock 或 gemini，收到「${choice}」`);
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("UUPON_AI=gemini 需要設定 GEMINI_API_KEY");
  return geminiProviders(makeModel(apiKey), {
    fast: env.UUPON_AI_MODEL_FAST?.trim() || defaultGeminiModels.fast,
    smart: env.UUPON_AI_MODEL_SMART?.trim() || defaultGeminiModels.smart,
  });
}

/** 讀取專案根目錄的 .env（不進版控）；已經設定的環境變數不會被覆寫 */
export function loadLocalEnv(file = ".env") {
  if (existsSync(file)) process.loadEnvFile(file);
}
