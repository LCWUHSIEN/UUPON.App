import { readFile } from "node:fs/promises";

import { imageCompositions, imageTheme, type ImageType } from "../../shared/images";
import { AiError } from "./failure";

/** 活動與品牌的原始資料。品牌資料來自管理端，新增品牌時自動帶入，不為個別品牌寫指令；還沒選品牌時是 null。 */
export interface ImageTheme {
  name: string;
  copy: string;
  brand: { category: string; description: string } | null;
}

/** 要畫的內容。scene 是英文畫面描述；沒有接文字模型或寫不出來時是 null，改用原始資料。 */
export interface ImageSubject extends ImageTheme {
  scene: string | null;
}

/** 剛才不能用的描述。problems 是畫出來的問題；空白表示描述被內容檢查擋下。 */
export interface RejectedScene {
  scene: string | null;
  problems: string[];
}

/** 把活動與品牌資料寫成英文畫面描述。有 rejected 時要換一個畫面。 */
export interface ImageSceneProvider {
  name: string;
  describe(theme: ImageTheme, framing: string, rejected: RejectedScene | null): Promise<unknown>;
}

/** 檢查畫好的圖片有沒有明顯畫錯 */
export interface ImageCheckProvider {
  name: string;
  check(image: { data: Uint8Array; mimeType: ImageType }, scene: string | null): Promise<unknown>;
}

export interface ImageProvider {
  name: string;
  source: string;
  notice: string;
  /** 真實的圖片模型：產圖前先由文字模型寫英文畫面描述，產圖後自動檢查 */
  usesScene?: true;
  generate(subject: ImageSubject, index: number): Promise<Uint8Array>;
}

export const mockImages: ImageProvider = {
  name: "mock",
  source: "模擬 AI（只驗證操作流程）",
  notice: "模擬 AI，只驗證操作流程，不使用真實額度。",
  generate: (_, index) => readFile(new URL(`../../shared/${["coffee", "drink", "bakery"][index]}.webp`, import.meta.url)),
};

/** 內容檢查擋下時的錯誤代碼。沒有設定可以關閉，正常的主題也可能誤判。 */
const BLOCKED_CODE = 3030;

/**
 * 固定規則由所有品牌共用，畫面內容來自 scene 或品牌與活動資料。
 * 小模型畫人與物品的前後位置容易出錯，所以只畫物品與場景。不列出身體部位等字眼，以免觸發內容檢查。
 */
function imagePrompt({ name, copy, brand, scene }: ImageSubject, index: number): string {
  const content = scene ?? [
    brand && `The business: ${[brand.category, brand.description].filter(Boolean).join(", ")}.`,
    `The campaign: ${imageTheme({ name, copy })}.`,
  ].filter(Boolean).join(" ");
  return [
    "Landscape editorial still-life photograph, an unattended scene of objects with no people.",
    content,
    imageCompositions[index].framing,
    "Every object is physically plausible with the correct number of parts. Calm uncluttered background on the left. Warm natural light.",
    "No text, lettering, numbers, logos, trademarks or watermarks.",
  ].join(" ");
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
    usesScene: true,
    async generate(subject, index) {
      const body = new FormData();
      body.set("prompt", imagePrompt(subject, index));
      body.set("width", "1024");
      body.set("height", "640");
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/${model}`, {
        method: "POST", headers: { Authorization: "Bearer " + token }, body, signal: AbortSignal.timeout(45000),
      });
      // 只記錄狀態碼與錯誤代碼，不轉送可能包含憑證或活動內容的供應商回應。
      if (!response.ok) {
        const status = response.status;
        const code = await errorCode(response);
        const reason = code === BLOCKED_CODE ? "blocked"
          : status === 401 || status === 403 ? "auth"
          : status === 429 ? "quota"
          : status === 408 || status === 504 ? "timeout"
          : status >= 500 ? "unavailable" : "unknown";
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
