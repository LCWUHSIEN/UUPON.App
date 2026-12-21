/**
 * 問卷摘要的 AI：只負責把開放式題目的文字歸納成重點（AGENTS.md R11、ADR 0006）。
 * 傳進來的文字都已去識別化；輸出由呼叫端以 Zod 與 acceptSummary 檢查。
 */
export interface SurveySummaryProvider {
  /** 顯示用的供應商名稱 */
  name: string;
  /** 是否為模擬 AI；為 true 時畫面必須標明「只驗證操作流程」 */
  simulated: boolean;
  /** 回傳未經驗證的輸出，應為 { points: [{ title, responseIds }] } */
  summarize(input: {
    questions: { question: string; answers: { responseId: string; text: string }[] }[];
  }): Promise<unknown>;
}

/** 模擬 AI 用的主題：文字含任一關鍵字就歸入該主題。只為示範資料準備，沒有呼叫真實模型。 */
const themes = [
  { title: "甜度偏高，希望可以調整甜度", keywords: ["太甜", "半糖", "糖漿", "減糖"] },
  { title: "價格偏高，希望有更多優惠", keywords: ["貴", "價格", "優惠", "便宜"] },
  { title: "關注燕麥奶等植物奶選擇", keywords: ["燕麥", "植物奶", "豆奶"] },
  { title: "尖峰時段等候較久", keywords: ["排隊", "等了", "很久"] },
  { title: "希望使用環保杯具與包裝", keywords: ["環保", "紙吸管", "杯套", "自備杯"] },
  { title: "喜歡秋季飲品的風味", keywords: ["好喝", "喜歡", "香", "延長", "再喝"] },
];

/** 文字含關鍵字，而且不是「不＋關鍵字」（例如「不好喝」不算「好喝」） */
const mentions = (text: string, keyword: string) => text.includes(keyword) && !text.includes(`不${keyword}`);

/**
 * 模擬 AI：關鍵字對照主題，依提到的回覆數排序；沒對到主題的回覆歸入「其他意見」。
 * 只是文字比對，可能歸錯，所以畫面要求點鑽人員逐項開啟原文覆核。
 */
export const keywordSurveySummary: SurveySummaryProvider = {
  name: "mock",
  simulated: true,
  async summarize({ questions }) {
    const answers = questions.flatMap((q) => q.answers);
    const matched = new Set<string>();
    const points = themes.map(({ title, keywords }) => {
      const responseIds = answers.filter(({ text }) => keywords.some((k) => mentions(text, k))).map((a) => a.responseId);
      for (const id of responseIds) matched.add(id);
      return { title, responseIds: [...new Set(responseIds)] };
    }).filter((p) => p.responseIds.length > 0).sort((a, b) => b.responseIds.length - a.responseIds.length);
    const others = [...new Set(answers.map((a) => a.responseId).filter((id) => !matched.has(id)))];
    return { points: others.length > 0 ? [...points, { title: "其他意見", responseIds: others }] : points };
  },
};
