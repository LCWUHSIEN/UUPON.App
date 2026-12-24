import { expect, type Page } from "@playwright/test";

/** 讓某個 AI 請求失敗。端到端測試用的模擬 AI 不會失敗，所以在瀏覽器端換掉回應；格式與 src/server/ai/failure.ts 相同，由 API 測試把關。 */
export async function breakAi(page: Page, url: string, message: string, aiReason?: string) {
  await page.route(url, (route) => {
    const body = route.request().postData();
    if (url.endsWith("/nearby") && !body?.includes('"mode":"ai"')) return route.fallback();
    return route.fulfill({ status: 503, json: { error: message, violations: [{ code: "ai-unavailable", message }], aiReason } });
  });
}

export const searchFailed = "AI 搜尋暫時無法使用，請改用關鍵字搜尋。";
export const summaryFailed = "摘要暫時無法產生，請直接查看下方的問卷原文。原因：API 額度用完或請求太頻繁。";
export const draftFailed = "AI 暫時無法產生草稿，你填寫的內容已保留，可重試或手動建立活動。原因：API 額度用完或請求太頻繁。";
export const aiDialog = (page: Page) => page.getByRole("dialog", { name: "AI 暫時無法使用" });

/** 等淡入動畫結束再截圖 */
export async function shootDialog(page: Page, path: string) {
  await expect(aiDialog(page)).toHaveCSS("opacity", "1");
  await page.screenshot({ path });
}
