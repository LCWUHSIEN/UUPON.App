import { readFile } from "node:fs/promises";

import { imageTheme } from "../../shared/images";
import { AiError } from "./failure";

/** 要畫的內容。品牌資料來自管理端，新增品牌時自動帶入，不為個別品牌寫指令；還沒選品牌時是 null。 */
export interface ImageSubject {
  name: string;
  copy: string;
  brand: { category: string; description: string } | null;
}

export interface ImageProvider {
  name: string;
  source: string;
  notice: string;
  generate(subject: ImageSubject, index: number): Promise<Uint8Array>;
}

export const mockImages: ImageProvider = {
  name: "mock",
  source: "模擬 AI（只驗證操作流程）",
  notice: "模擬 AI，只驗證操作流程，不使用真實額度。",
  generate: (_, index) => readFile(new URL(`../../shared/${["coffee", "drink", "bakery"][index]}.webp`, import.meta.url)),
};

/**
 * 指令分三層：所有品牌共用的固定規則、品牌的類別與介紹、活動名稱與文案。
 * 小模型畫人與物品的前後位置容易出錯，所以只畫物品與場景；重點是寫清楚要畫什麼，不只寫不要什麼。
 */
function imagePrompt({ name, copy, brand }: ImageSubject): string {
  return [
    "Landscape editorial still-life photograph of products, tools and their setting. The scene is unattended: no people, no hands, no body parts.",
    brand && `The business: ${[brand.category, brand.description].filter(Boolean).join(", ")}.`,
    `The campaign: ${imageTheme({ name, copy })}.`,
    "If the business offers a service, show only its tools and the finished result, not anyone doing it.",
    "Place one clear main object on the right, whole and physically plausible, with a calm uncluttered background on the left. Warm natural light.",
    "No text, lettering, numbers, logos, trademarks or watermarks.",
  ].filter(Boolean).join(" ");
}

/** Cloudflare 錯誤回應的數字代碼。只取數字，訊息可能包含憑證或活動內容，不記錄。 */
async function errorCode(response: Response): Promise<number | null> {
  const body = await response.json().catch(() => null) as { errors?: { code?: unknown }[] } | null;
  const code = Array.isArray(body?.errors) ? body.errors[0]?.code : null;
  return Number.isSafeInteger(code) ? code as number : null;
}

export function imagesFromEnv(env: NodeJS.ProcessEnv): ImageProvider {
  if (env.UUPON_IMAGES === "mock") return mockImages;
  const account = env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = env.CLOUDFLARE_API_TOKEN?.trim();
  if (!account || !token) {
    const missing = [!account && "帳戶 ID", !token && "API 權杖"].filter(Boolean).join("與");
    const notice = `尚未設定 Cloudflare ${missing}，保留原圖或示意圖，仍可發布。`;
    return { name: "cloudflare", source: "", notice, async generate() { throw new AiError("auth", notice); } };
  }

  const model = "@cf/black-forest-labs/flux-2-klein-4b";
  return {
    name: `cloudflare:${model}`,
    source: "AI 產生（Cloudflare Workers AI）",
    notice: "依品牌資料、活動名稱與文案產生 8:5 橫式圖片，只畫物品與場景，不畫人物。",
    async generate(subject) {
      const body = new FormData();
      body.set("prompt", imagePrompt(subject));
      body.set("width", "1024");
      body.set("height", "640");
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/${model}`, {
        method: "POST", headers: { Authorization: "Bearer " + token }, body, signal: AbortSignal.timeout(45000),
      });
      // 只記錄狀態碼與錯誤代碼，不轉送可能包含憑證或活動內容的供應商回應。
      if (!response.ok) {
        const status = response.status;
        const reason = status === 401 || status === 403 ? "auth"
          : status === 429 ? "quota"
          : status === 408 || status === 504 ? "timeout"
          : status >= 500 ? "unavailable" : "unknown";
        const code = await errorCode(response);
        throw new AiError(reason, `Workers AI HTTP ${status}${code === null ? "" : `（錯誤代碼 ${code}）`}`);
      }
      const data = await response.json() as { success: boolean; result?: { image?: string } } | null;
      if (!data?.success || typeof data.result?.image !== "string") {
        throw new AiError("invalid-output", "Workers AI 回應缺少圖片");
      }
      return Buffer.from(data.result.image, "base64");
    },
  };
}
