import type { SurveyTextResponse } from "../../shared/survey-summary";

/**
 * 問卷摘要的 AI：只負責把去識別化的文字回覆整理成重點，並指出每個重點的原文（AGENTS.md R11、ADR 0006）。
 * 輸出由呼叫端以 Zod 與 checkSurveySummary 檢查，引用不到原文的重點視為 AI 失敗。
 */
export interface SurveySummaryProvider {
  /** 顯示用的供應商名稱 */
  name: string;
  /** 是否為模擬 AI；為 true 時畫面必須標明「只驗證操作流程」 */
  simulated: boolean;
  /** 回傳未經驗證的輸出：[{ text, responseIds }] */
  summarize(input: { campaignName: string; question: string; responses: SurveyTextResponse[] }): Promise<unknown>;
}

const themes = [
  { label: "口味與風味", keywords: ["口味", "味道", "好喝", "香", "酸", "苦", "甜"] },
  { label: "價格與優惠", keywords: ["價", "貴", "便宜", "優惠", "折扣", "點數"] },
  { label: "包裝與環保", keywords: ["包裝", "環保", "杯", "吸管", "減塑"] },
  { label: "門市與服務", keywords: ["門市", "排隊", "等候", "服務", "外送", "座位"] },
  { label: "新品期待", keywords: ["新品", "季節", "限定", "新口味"] },
];

/** 模擬 AI：以關鍵字規則分組，沒有呼叫真實模型。同一則回覆可支持多個重點。 */
export const ruleBasedSurveySummary: SurveySummaryProvider = {
  name: "mock",
  simulated: true,
  async summarize({ responses }) {
    const grouped = themes.map(({ label, keywords }) => ({
      label, ids: responses.filter(({ text }) => keywords.some((k) => text.includes(k))).map(({ id }) => id),
    }));
    const covered = new Set(grouped.flatMap(({ ids }) => ids));
    const other = responses.filter(({ id }) => !covered.has(id)).map(({ id }) => id);
    const all = [...grouped, { label: "其他意見", ids: other }].filter(({ ids }) => ids.length > 0);
    return all.sort((a, b) => b.ids.length - a.ids.length)
      .map(({ label, ids }) => ({ text: `${label}：${ids.length} 則回覆提到`, responseIds: ids }));
  },
};
