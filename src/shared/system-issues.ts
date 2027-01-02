/** AI 失敗的原因 */
export const aiFailureReasons = [
  "timeout", "quota", "connection", "auth", "unavailable", "no-answer", "invalid-output", "blocked", "unknown",
] as const;
export type AiFailureReason = (typeof aiFailureReasons)[number];
export type IssueReason = AiFailureReason | "server-error";

/** 原因的名稱與建議處理方式 */
export const issueReasons: Record<IssueReason, { label: string; hint: string }> = {
  timeout: { label: "AI 逾時沒有回應", hint: "稍後重試；常發生時檢查資料量是否太大，或換回應較快的模型。" },
  quota: { label: "API 額度用完或請求太頻繁", hint: "等一分鐘再試。活動圖片請到 Cloudflare 查看 Workers AI 用量，文字功能請到 AI Studio 檢查每日額度。" },
  connection: { label: "連不上 AI 服務", hint: "檢查伺服器的對外網路、防火牆與代理設定。" },
  auth: { label: "API 金鑰無效或沒有權限", hint: "活動圖片請檢查 Cloudflare 帳戶 ID、API 權杖與 Workers AI 權限。文字功能請檢查 GEMINI_API_KEY 是否有效。" },
  unavailable: { label: "AI 服務暫時忙碌或故障", hint: "稍後重試；持續發生時查看供應商的服務狀態。" },
  "no-answer": { label: "AI 沒有回答", hint: "模型可能拒絕回答；檢查輸入的內容後重試。" },
  "invalid-output": { label: "AI 回覆的格式不符", hint: "重試；常發生時檢查提示詞與模型版本。" },
  blocked: { label: "被圖片服務的內容檢查擋下，可能是誤判", hint: "再試一次，或換個活動名稱、文案的寫法；仍失敗時請直接上傳圖片。" },
  unknown: { label: "原因不明的 AI 錯誤", hint: "依詳細內容與伺服器記錄排查。" },
  "server-error": { label: "伺服器程式錯誤", hint: "依詳細內容的路徑與伺服器記錄排查。" },
};

/** campaign-plan（從文件產生活動）已移除，保留名稱才能顯示以前的紀錄 */
export const issueSources = {
  "campaign-image": "活動圖片",
  "ai-search": "AI 搜尋", "smart-search": "智慧搜尋", "redemption-assistant": "兌換助理", "survey-summary": "問卷摘要", "campaign-draft": "活動草稿", "campaign-plan": "從文件產生活動", server: "伺服器",
} as const;
export type IssueSource = keyof typeof issueSources;

export interface SystemIssue {
  id: number;
  /** 實際時間 */
  at: string;
  source: IssueSource;
  reason: IssueReason;
  /** AI 供應商與模型；不是 AI 的問題時是 null */
  provider: string | null;
  detail: string;
}
