import { HttpError } from "../errors";
import { readFile } from "node:fs/promises";

export interface ImageProvider {
  source: string;
  notice: string;
  generate(theme: string, index: number): Promise<Uint8Array>;
}

export const mockImages: ImageProvider = {
  source: "模擬 AI（只驗證操作流程）",
  notice: "模擬 AI，只驗證操作流程，不使用真實額度。",
  generate: (_, index) => readFile(new URL(`../../shared/${["coffee", "drink", "bakery"][index]}.webp`, import.meta.url)),
};

export function imagesFromEnv(env: NodeJS.ProcessEnv): ImageProvider {
  if (env.UUPON_IMAGES === "mock") return mockImages;
  const account = env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = env.CLOUDFLARE_API_TOKEN?.trim();
  if (!account || !token) {
    const missing = [!account && "帳戶 ID", !token && "API 權杖"].filter(Boolean).join("與");
    const notice = `尚未設定 Cloudflare ${missing}，保留原圖或示意圖，仍可發布。`;
    return { source: "", notice, async generate() { throw new HttpError(503, notice); } };
  }

  const model = "@cf/black-forest-labs/flux-2-klein-4b";
  return {
    source: "AI 產生（Cloudflare Workers AI）",
    notice: "依已儲存的活動名稱與文案產生 8:5 橫式圖片。",
    async generate(theme) {
      const body = new FormData();
      body.set("prompt", `Landscape editorial photograph for this campaign: ${theme}. Show the subject on the right. No text, lettering, numbers, logos, trademarks or watermarks.`);
      body.set("width", "1024");
      body.set("height", "640");
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/${model}`, {
        method: "POST", headers: { Authorization: "Bearer " + token }, body, signal: AbortSignal.timeout(45000),
      });
      if (response.status === 429) throw new HttpError(503, "圖片額度不足或請求過於頻繁，仍可使用原圖或示意圖發布。");
      if (!response.ok) throw new Error();
      const data = await response.json() as { success: boolean; result?: { image?: string } };
      if (!data.success || typeof data.result?.image !== "string") throw new Error();
      return Buffer.from(data.result.image, "base64");
    },
  };
}
