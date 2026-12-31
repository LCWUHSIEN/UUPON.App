/* AI 產生的活動，每個欄位的來源（ADR 0037）。活動頁會列出，供審核時確認。 */

/** 會標明來源的欄位；活動頁依這個順序列出 */
export const sourceFieldLabels = {
  brandId: "品牌", storeIds: "適用門市", templateId: "任務模板", templateFields: "任務內容",
  publishDate: "發布日", startDate: "開始日", endDate: "結束日", reward: "獎勵點數", quota: "名額", budget: "預算",
  copyStyle: "文案風格", placement: "版位", giveaway: "贈品資訊",
} as const;
export type SourceField = keyof typeof sourceFieldLabels;
export const sourceFieldIds = Object.keys(sourceFieldLabels) as SourceField[];

/** 欄位來源。document、note、missing 只出現在以前從文件產生的活動（ADR 0028，已取代），保留才能顯示當時的依據 */
export const originLabels = { form: "表單填寫", document: "文件寫明", note: "補充說明", ai: "AI 建議", missing: "沒有提到" } as const;
export type Origin = keyof typeof originLabels;
export interface FieldSource {
  origin: Origin;
  /** 文件或補充說明的原文；用關鍵字產生的活動是 null */
  quote: string | null;
  /** AI 或規則這樣安排的理由 */
  reason: string | null;
}
export type FieldSources = Partial<Record<SourceField, FieldSource>>;
